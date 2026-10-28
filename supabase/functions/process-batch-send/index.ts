// Background mass-email sender. Runs on cron + can be invoked on demand.
// Picks up batches with status 'queued' or 'sending', sends up to BATCH_LIMIT
// pending recipients per invocation, then either re-queues itself or marks
// the batch complete.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const BATCH_LIMIT = 20; // emails sent per invocation (kept small so a run always finishes)
const SEND_DELAY_MS = 100; // small delay between sends to avoid Nylas rate limits
const MAX_RUN_MS = 60_000; // hard wall-clock budget for the sending loop
const MAX_CHAIN_DEPTH = 40; // safety cap on self re-invocation chains
const STUCK_SENDING_MS = 10 * 60_000; // reclaim rows left 'sending' by a crashed run

function replaceTokens(text: string, client: Record<string, unknown> | null): string {
  if (!client || !text) return text;
  return text
    .replace(/\{\{\s*first[_. ]?name\s*\}\}/gi, (client.first_name as string) || "")
    .replace(/\{\{\s*last[_. ]?name\s*\}\}/gi, (client.last_name as string) || "")
    .replace(/\{\{email\}\}/gi, (client.email as string) || "")
    .replace(/\{\{phone\}\}/gi, (client.phone as string) || "")
    .replace(/\{\{\s*company[_. ]?name\s*\}\}/gi, (client.company_name as string) || "")
    .replace(/\{\{notes\}\}/gi, (client.notes as string) || "")
    .replace(/\{\{today_date\}\}/gi, new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }));
}

function extractLinkTags(html: string): { mappings: Array<{ url: string; tagId: string }>; cleanedHtml: string } {
  const mappings: Array<{ url: string; tagId: string }> = [];
  if (!html) return { mappings, cleanedHtml: html };
  const cleaned = html.replace(/<a\b[^>]*>/gi, (match) => {
    const hrefM = match.match(/\bhref=["']([^"']+)["']/i);
    const tagM = match.match(/\bdata-tag-id=["']([^"']+)["']/i);
    if (hrefM && tagM) mappings.push({ url: hrefM[1], tagId: tagM[1] });
    return match.replace(/\s*data-tag-id=["'][^"']*["']/i, "");
  });
  return { mappings, cleanedHtml: cleaned };
}

/** Fire-and-forget re-invocation so the remaining recipients keep draining. */
async function reinvoke(targetBatchId: string | null, depth: number) {
  if (depth >= MAX_CHAIN_DEPTH) {
    console.warn("[process-batch-send] chain depth cap reached — leaving rest to cron");
    return;
  }
  try {
    await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/process-batch-send`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      },
      body: JSON.stringify({ batch_id: targetBatchId, depth: depth + 1 }),
    });
  } catch (err) {
    console.error("[process-batch-send] re-invoke failed:", err);
  }
}

async function runQueue(targetBatchId: string | null, depth: number) {
  const startedAt = Date.now();
  const outOfTime = () => Date.now() - startedAt > MAX_RUN_MS;

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Find batches to process — keep the per-run set small so a run always finishes.
    const batchQuery = supabase
      .from("email_batches")
      .select("id, subject, body, preview_text, sender_user_id, org_id, total_count, sent_count, status, throttle_hours, created_at")
      .in("status", ["queued", "sending"])
      .order("created_at", { ascending: true })
      .limit(2);

    if (targetBatchId) batchQuery.eq("id", targetBatchId);

    const { data: batches, error: batchErr } = await batchQuery;
    if (batchErr) {
      console.error("[process-batch-send] batch query failed:", batchErr.message);
      return;
    }

    if (!batches || batches.length === 0) return;

    // Reclaim recipients abandoned by a crashed/timed-out run so a batch can
    // never stay stuck in "sending" with nothing pending.
    const staleBefore = new Date(Date.now() - STUCK_SENDING_MS).toISOString();
    for (const b of batches as any[]) {
      await supabase
        .from("email_batch_recipients")
        .update({ status: "pending" })
        .eq("batch_id", b.id)
        .eq("status", "sending")
        .lt("updated_at", staleBefore);
    }

    const APP_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";
    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
    if (!NYLAS_API_KEY) {
      console.error("[process-batch-send] NYLAS_API_KEY missing");
      return;
    }

    let totalSent = 0;
    let workRemains = false;

    const isCancelled = async (id: string) => {
      const { data } = await supabase.from("email_batches").select("status").eq("id", id).maybeSingle();
      const st = (data as any)?.status;
      return st === "cancelled" || st === "paused";
    };

    for (const batch of batches as any[]) {
      if (await isCancelled(batch.id)) continue;
      // Mark as sending
      if (batch.status !== "sending") {
        await supabase.from("email_batches").update({ status: "sending" }).eq("id", batch.id);
      }

      // Get sender's connected Nylas account
      const { data: accountRows } = await supabase
        .from("connected_email_accounts")
        .select("id, refresh_token, account_id, email_address")
        .eq("user_id", batch.sender_user_id)
        .eq("is_active", true)
        .limit(1);
      const account = accountRows?.[0];
      if (!account) {
        console.warn(`[process-batch-send] no active inbox for batch ${batch.id}, skipping`);
        await supabase.from("email_batches").update({ status: "failed" }).eq("id", batch.id);
        continue;
      }
      const grantId = account.refresh_token || account.account_id;

      // Get org info for compliance footer
      const { data: org } = await supabase
        .from("organizations")
        .select("name, contact_email, mailing_address")
        .eq("id", batch.org_id)
        .maybeSingle();

      // ATOMIC CLAIM: grab the next chunk of pending recipients and flip
      // them to 'sending' in one statement so concurrent invocations of
      // this function (cron overlap, manual re-trigger, etc.) cannot
      // pick up the same rows and double-send.
      // SLOW SEND (cool down): if the batch has a throttle window, only allow
      // the share of recipients that "should" have gone out by now, so the
      // send is spread evenly across the chosen period.
      let claimLimit = BATCH_LIMIT;
      const throttleHours = Number(batch.throttle_hours) || 0;
      if (throttleHours > 0 && batch.total_count > 0) {
        const startedMs = new Date(batch.created_at).getTime();
        const elapsedMs = Math.max(0, Date.now() - startedMs);
        const windowMs = throttleHours * 3600_000;
        const allowedSoFar = Math.ceil((elapsedMs / windowMs) * batch.total_count);
        const { count: alreadyHandled } = await supabase
          .from("email_batch_recipients")
          .select("id", { count: "exact", head: true })
          .eq("batch_id", batch.id)
          .in("status", ["sent", "sending", "failed", "skipped"]);
        const allowance = Math.min(batch.total_count, allowedSoFar) - (alreadyHandled || 0);
        claimLimit = Math.min(BATCH_LIMIT, Math.max(0, allowance));
        if (claimLimit === 0) {
          const { count: stillPending } = await supabase
            .from("email_batch_recipients")
            .select("id", { count: "exact", head: true })
            .eq("batch_id", batch.id)
            .eq("status", "pending");
          if (stillPending) {
            console.log(`[process-batch-send] batch ${batch.id} throttled — waiting for next window`);
            continue;
          }
          // nothing pending: fall through so the batch can be marked complete
        }
      }

      const { data: claimedIds, error: claimErr } = await supabase.rpc(
        "claim_batch_recipients",
        { p_batch_id: batch.id, p_limit: claimLimit }
      );

      if (claimErr) {
        console.error(`[process-batch-send] claim failed for batch ${batch.id}:`, claimErr.message);
        continue;
      }

      const claimedIdList = (claimedIds as Array<{ id: string }> | null)?.map((r) => r.id) ?? [];

      if (claimedIdList.length === 0) {
        // Nothing left to claim. If nothing is still 'sending' either,
        // the batch is fully drained → mark complete.
        const { count: inFlight } = await supabase
          .from("email_batch_recipients")
          .select("id", { count: "exact", head: true })
          .eq("batch_id", batch.id)
          .in("status", ["pending", "sending"]);
        if (!inFlight) {
          const { count: sentCount } = await supabase
            .from("email_batch_recipients")
            .select("id", { count: "exact", head: true })
            .eq("batch_id", batch.id)
            .eq("status", "sent");
          await supabase.from("email_batches").update({
            status: "complete",
            sent_count: sentCount || 0,
            completed_at: new Date().toISOString(),
          }).eq("id", batch.id);
        }
        continue;
      }

      // Hydrate the claimed rows with the data we need to send
      const { data: recipients } = await supabase
        .from("email_batch_recipients")
        .select("id, client_id, email, sort_order")
        .in("id", claimedIdList)
        .order("sort_order", { ascending: true });

      if (!recipients || recipients.length === 0) {
        continue;
      }

      // Send each one
      let sentInBatch = 0;
      for (const r of recipients as any[]) {
        // Honour a mid-flight stop request
        if (sentInBatch % 5 === 0 && await isCancelled(batch.id)) {
          console.log(`[process-batch-send] batch ${batch.id} cancelled — halting`);
          break;
        }
        // Stay inside the wall-clock budget; anything untouched is released
        // back to 'pending' below and picked up by the next run.
        if (outOfTime()) {
          console.log(`[process-batch-send] batch ${batch.id} out of time — yielding`);
          await supabase
            .from("email_batch_recipients")
            .update({ status: "pending" })
            .in("id", (recipients as any[]).slice(sentInBatch).map((x) => x.id));
          workRemains = true;
          break;
        }
        sentInBatch++;
        try {
          // Lookup client for token replacement + unsub check
          let clientData: Record<string, unknown> | null = null;
          if (r.client_id) {
            let { data: cd } = await supabase
              .from("clients")
              .select("first_name, last_name, email, phone, company_name, notes, email_status, is_unsubscribed")
              .eq("id", r.client_id)
              .maybeSingle();
            // Safety: never personalize with a contact whose email doesn't
            // match the address we're actually sending to.
            const cdEmail = String((cd as any)?.email || "").trim().toLowerCase();
            if (cd && cdEmail && cdEmail !== String(r.email || "").trim().toLowerCase()) {
              console.warn(`[process-batch-send] recipient/client email mismatch on ${r.id} — re-resolving by email`);
              const { data: byEmail } = await supabase
                .from("clients")
                .select("first_name, last_name, email, phone, company_name, notes, email_status, is_unsubscribed")
                .eq("org_id", batch.org_id)
                .ilike("email", r.email.trim())
                .maybeSingle();
              cd = (byEmail as any) ?? null;
            }
            clientData = cd;
            if (cd?.email_status === "unsubscribed" || cd?.is_unsubscribed === true) {
              await supabase.from("email_batch_recipients").update({
                status: "skipped",
                error: "unsubscribed",
              }).eq("id", r.id);
              continue;
            }
          }

          const resolvedSubject = replaceTokens(batch.subject || "", clientData);
          const resolvedBody = replaceTokens(batch.body || "", clientData);
          const resolvedPreview = replaceTokens(batch.preview_text || "", clientData);

          let finalBody = resolvedBody;
          if (resolvedPreview) {
            const preheader = `<div style="display:none;font-size:1px;color:#ffffff;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${resolvedPreview}</div>`;
            finalBody = preheader + finalBody;
          }

          // Extract link→tag mappings + strip data-tag-id from outgoing HTML
          const { mappings: linkTagMappings, cleanedHtml } = extractLinkTags(finalBody);
          finalBody = cleanedHtml;

          // Unsubscribe token (org-scoped)
          const unsubToken = crypto.randomUUID();
          await supabase.from("email_unsubscribe_tokens").upsert({
            email: r.email.trim(),
            token: unsubToken,
            used_at: null,
            org_id: batch.org_id,
          }, { onConflict: "email,org_id" });

          const unsubUrl = `${APP_URL}/unsubscribe?token=${unsubToken}`;
          const companyName = (org?.name as string) || "";
          const mailingAddress = (org?.mailing_address as string) || "";
          const contactEmail = (org?.contact_email as string) || "";
          const infoLine = [companyName, mailingAddress, contactEmail].filter(Boolean).join(" · ");
          const complianceFooter = `
<div style="margin-top:32px;padding-top:16px;border-top:1px solid #e5e5e5;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr><td style="text-align:center;padding:16px 24px;">
      <p style="font-family:'Raleway',Arial,sans-serif;font-size:11px;color:#999999;margin:0 0 6px 0;line-height:1.5;">${infoLine}</p>
      <p style="font-family:'Raleway',Arial,sans-serif;font-size:11px;color:#999999;margin:0;line-height:1.5;">
        You received this email because you are a contact of ${companyName || "this organization"}.
        <a href="${unsubUrl}" style="color:#999999;text-decoration:underline;" target="_blank">Unsubscribe</a>
      </p>
    </td></tr>
  </table>
</div>`;

          // Inject footer (same logic as send-email)
          if (finalBody.includes("</body>")) {
            const bodyCloseIdx = finalBody.lastIndexOf("</body>");
            const beforeBody = finalBody.substring(0, bodyCloseIdx);
            const lastTableClose = beforeBody.lastIndexOf("</table>");
            if (lastTableClose > 0) {
              const secondLastTableClose = beforeBody.lastIndexOf("</table>", lastTableClose - 1);
              if (secondLastTableClose > 0) {
                const insertAt = secondLastTableClose + "</table>".length;
                finalBody = finalBody.substring(0, insertAt) + complianceFooter + finalBody.substring(insertAt);
              } else {
                finalBody = finalBody.replace("</body>", complianceFooter + "</body>");
              }
            } else {
              finalBody = finalBody.replace("</body>", complianceFooter + "</body>");
            }
          } else {
            finalBody = finalBody + complianceFooter;
          }

          const messagePayload: Record<string, unknown> = {
            subject: resolvedSubject,
            body: finalBody,
            to: [{ email: r.email.trim() }],
            tracking_options: { opens: true, links: true, thread_replies: true },
            custom_headers: [
              { name: "List-Unsubscribe", value: `<${unsubUrl}>` },
              { name: "List-Unsubscribe-Post", value: "List-Unsubscribe=One-Click" },
            ],
          };

          const sendRes = await fetch(`https://api.us.nylas.com/v3/grants/${grantId}/messages/send`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${NYLAS_API_KEY}`,
              Accept: "application/json",
            },
            body: JSON.stringify(messagePayload),
          });
          const sendData = await sendRes.json();

          if (!sendRes.ok) {
            console.error(`[process-batch-send] Nylas send failed for ${r.email}:`, sendData);
            await supabase.from("email_batch_recipients").update({
              status: "failed",
              error: typeof sendData === "object" ? JSON.stringify(sendData).slice(0, 500) : String(sendData),
            }).eq("id", r.id);
            continue;
          }

          // Log to emails table
          const { data: emailRow } = await supabase.from("emails").insert({
            user_id: batch.sender_user_id,
            account_id: account.id,
            external_message_id: sendData.data?.id || sendData.id || null,
            thread_id: sendData.data?.thread_id || null,
            subject: resolvedSubject,
            body: finalBody,
            sender: account.email_address || "",
            recipient: r.email,
            direction: "outbound",
            client_id: r.client_id || null,
            batch_id: batch.id,
            sent_at: new Date().toISOString(),
          }).select("id").single();

          await supabase.from("email_batch_recipients").update({
            status: "sent",
            sent_at: new Date().toISOString(),
            email_id: emailRow?.id || null,
          }).eq("id", r.id);

          // Persist link→tag mappings
          if (emailRow?.id && linkTagMappings.length > 0) {
            await supabase.from("email_link_tags").insert(
              linkTagMappings.map(m => ({
                email_id: emailRow.id,
                url: m.url,
                tag_id: m.tagId,
              }))
            );
          }

          totalSent++;
          if (SEND_DELAY_MS > 0) await new Promise((res) => setTimeout(res, SEND_DELAY_MS));
        } catch (err) {
          console.error(`[process-batch-send] error sending to ${r.email}:`, err);
          await supabase.from("email_batch_recipients").update({
            status: "failed",
            error: String(err).slice(0, 500),
          }).eq("id", r.id);
        }
      }

      // Update sent_count for live progress
      const { count: sentSoFar } = await supabase
        .from("email_batch_recipients")
        .select("id", { count: "exact", head: true })
        .eq("batch_id", batch.id)
        .eq("status", "sent");
      await supabase.from("email_batches").update({ sent_count: sentSoFar || 0 }).eq("id", batch.id);

      // Check if anything pending remains
      const { count: pendingLeft } = await supabase
        .from("email_batch_recipients")
        .select("id", { count: "exact", head: true })
        .eq("batch_id", batch.id)
        .eq("status", "pending");
      if (!pendingLeft && !(await isCancelled(batch.id))) {
        await supabase.from("email_batches").update({
          status: "complete",
          completed_at: new Date().toISOString(),
        }).eq("id", batch.id);
      } else if (pendingLeft && !(await isCancelled(batch.id))) {
        workRemains = true;
      }
    }

    console.log(`[process-batch-send] run complete — sent ${totalSent}, more work: ${workRemains}`);

    // Explicitly hand the remainder to a fresh invocation instead of waiting
    // for the next cron pass (and instead of running past the time limit).
    if (workRemains) await reinvoke(targetBatchId, depth);
  } catch (err) {
    console.error("[process-batch-send] fatal:", err);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  let targetBatchId: string | null = null;
  let depth = 0;
  try {
    const body = await req.json();
    targetBatchId = body?.batch_id ?? null;
    depth = Number(body?.depth) || 0;
  } catch {
    // no body — process whatever's queued
  }

  // Do the sending in a background task and answer the caller immediately, so
  // the request can never be killed mid-send (previously surfaced as a 520).
  const work = runQueue(targetBatchId, depth);
  try {
    (globalThis as any).EdgeRuntime?.waitUntil?.(work);
  } catch {
    // fall through — work still runs
  }

  return new Response(JSON.stringify({ ok: true, accepted: true }), {
    status: 202,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
