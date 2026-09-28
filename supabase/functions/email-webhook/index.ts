import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { upsertFolder, setEmailFolders, extractFolderIds, classifyFolder } from "../_shared/email-folders.ts";


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Nylas webhook verification challenge (GET request with ?challenge=xxx)
  if (req.method === "GET") {
    const url = new URL(req.url);
    const challenge = url.searchParams.get("challenge");
    if (challenge) {
      return new Response(challenge, {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "text/plain" },
      });
    }
    return new Response("OK", { headers: corsHeaders });
  }

  try {
    // Optional: verify webhook signature from unified API
    const webhookSecret = Deno.env.get("EMAIL_WEBHOOK_SECRET");
    if (webhookSecret) {
      const signature = req.headers.get("x-webhook-signature") || req.headers.get("x-api-signature");
      // Add signature verification logic for your specific unified API provider
    }

    const payload = await req.json();
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Determine event type — adapt field names to your unified API provider
    const eventType = payload.type || payload.event || payload.event_type;
    const eventData = payload.data || payload;

    console.log(`Webhook received: ${eventType}`, JSON.stringify(payload).substring(0, 500));

    // Nylas v3 CloudEvents format: grant_id can be at multiple levels
    const extractGrantId = (data: any, root: any): string | undefined => {
      return data?.grant_id
        || data?.object?.grant_id
        || data?.account_id
        || data?.object?.account_id
        || root?.grant_id
        || root?.object?.grant_id;
    };

    switch (eventType) {
      // ── New inbound email ──
      case "message.created":
      case "message.received":
      case "email.received": {
        const accountId = extractGrantId(eventData, payload);

        console.log("Extracted accountId:", accountId, "eventData keys:", Object.keys(eventData));


        // Find the connected account to get the user_id
        const { data: account } = await supabaseAdmin
          .from("connected_email_accounts")
          .select("id, user_id, email_address")
          .eq("account_id", accountId)
          .eq("is_active", true)
          .limit(1);

        if (!account || account.length === 0) {
          console.warn("No matching account for webhook:", accountId);
          return new Response(JSON.stringify({ received: true, skipped: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const emailAccount = account[0];
        const message = eventData.message || eventData.object || eventData;


        // Try to match sender/recipient to a CRM contact
        const senderEmail = extractEmail(message.from || message.sender);
        const recipientEmail = extractEmail(message.to?.[0]?.email || message.to || message.recipient);

        let clientId: string | null = null;
        const contactEmail = senderEmail !== emailAccount.email_address ? senderEmail : recipientEmail;
        if (contactEmail) {
          // Only match contacts belonging to the mailbox owner's organization(s).
          const { data: ownerRoles } = await supabaseAdmin
            .from("user_roles")
            .select("org_id")
            .eq("user_id", emailAccount.user_id)
            .eq("role", "admin");
          const ownerOrgIds = (ownerRoles || []).map((r: any) => r.org_id).filter(Boolean);
          if (ownerOrgIds.length > 0) {
            const { data: client } = await supabaseAdmin
              .from("clients")
              .select("id")
              .in("org_id", ownerOrgIds)
              .eq("email", contactEmail)
              .limit(1);
            if (client && client.length > 0) {
              clientId = client[0].id;
            }
          }
        }

        // Check for duplicate — check both RFC message_id and Nylas object id
        const rfcMessageId = message.message_id;
        const nylasId = eventData.object ? message.id : null;
        const externalId = rfcMessageId || nylasId;

        // Check by RFC Message-ID first, then by Nylas internal ID
        const idsToCheck = [rfcMessageId, nylasId].filter(Boolean);
        for (const checkId of idsToCheck) {
          const { data: existing } = await supabaseAdmin
            .from("emails")
            .select("id")
            .eq("external_message_id", checkId)
            .limit(1);
          if (existing && existing.length > 0) {
            return new Response(JSON.stringify({ received: true, duplicate: true }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }

        // Also skip outbound emails sent recently for this account+recipient (catch-all dedup)
        const direction = senderEmail === emailAccount.email_address ? "outbound" : "inbound";
        if (direction === "outbound" && message.subject) {
          const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
          const { data: recentDup } = await supabaseAdmin
            .from("emails")
            .select("id")
            .eq("user_id", emailAccount.user_id)
            .eq("direction", "outbound")
            .eq("subject", message.subject || "")
            .eq("recipient", recipientEmail || "")
            .gte("created_at", fiveMinAgo)
            .limit(1);
          if (recentDup && recentDup.length > 0) {
            return new Response(JSON.stringify({ received: true, duplicate: true, reason: "recent_match" }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }

        // direction already computed above

        await supabaseAdmin.from("emails").insert({
          user_id: emailAccount.user_id,
          account_id: emailAccount.id,
          external_message_id: externalId || null,
          thread_id: message.thread_id || null,
          subject: message.subject || "(no subject)",
          body: message.body || message.snippet || "",
          sender: senderEmail || "",
          recipient: recipientEmail || "",
          cc: message.cc ? (Array.isArray(message.cc) ? message.cc.map((c: any) => c.email || c).join(", ") : message.cc) : null,
          direction,
          client_id: clientId,
          received_at: message.date || message.received_at || new Date().toISOString(),
          sent_at: direction === "outbound" ? (message.date || new Date().toISOString()) : null,
          is_read: direction === "outbound",
        }).select("id").single().then(async ({ data: insertedRow }: any) => {
          // Sync folder membership + read/star flags from the provider payload.
          if (insertedRow?.id) {
            const providerFolderIds = extractFolderIds(message);
            if (providerFolderIds.length > 0) {
              try { await setEmailFolders(supabaseAdmin, insertedRow.id, emailAccount.id, providerFolderIds); } catch (e) { console.warn("setEmailFolders failed:", e); }
            }
            await supabaseAdmin.from("emails").update({
              is_read: message.unread === undefined ? direction === "outbound" : !message.unread,
              is_starred: !!message.starred,
              provider_updated_at: new Date().toISOString(),
            }).eq("id", insertedRow.id);
          }
        });


        // ── Auto-flag unverified contacts (5+ outbound emails, 0 opens) ──
        if (direction === "outbound" && clientId) {
          const { data: outboundStats } = await supabaseAdmin
            .from("emails")
            .select("id, opens_count")
            .eq("user_id", emailAccount.user_id)
            .eq("client_id", clientId)
            .eq("direction", "outbound");

          if (outboundStats && outboundStats.length >= 5) {
            const totalOpens = outboundStats.reduce((sum: number, e: any) => sum + (e.opens_count || 0), 0);
            if (totalOpens === 0) {
              // Only flag if not already bounced/unsubscribed/complained
              const { data: currentClient } = await supabaseAdmin
                .from("clients")
                .select("email_status")
                .eq("id", clientId)
                .single();
              if (currentClient && currentClient.email_status === "active") {
                await supabaseAdmin.from("clients").update({ email_status: "unverified" }).eq("id", clientId);
                console.log(`Auto-flagged client ${clientId} as unverified (5+ emails, 0 opens)`);
              }
            }
          }
        }

        // ── Auto-detect bounce-back emails (runs for BOTH inbound and outbound) ──
        // Gmail threads bounce notifications under original sender, so Nylas may
        // report them as "outbound" — we must check regardless of direction.
        {
          const senderLower = (senderEmail || "").toLowerCase();
          const subjectLower = (message.subject || "").toLowerCase();
          const bodyText = (message.body || message.snippet || "").toLowerCase();

          const isFromMailerDaemon =
            senderLower.includes("mailer-daemon") ||
            senderLower.includes("postmaster") ||
            senderLower.includes("mail-daemon") ||
            senderLower.includes("mailerdaemon") ||
            senderLower.includes("mail delivery");

          const hasDeliveryKeywordsInSubject =
            subjectLower.includes("address not found") ||
            subjectLower.includes("wasn't delivered") ||
            subjectLower.includes("was not delivered") ||
            subjectLower.includes("undeliverable") ||
            subjectLower.includes("delivery status") ||
            subjectLower.includes("delivery incomplete") ||
            subjectLower.includes("delivery failure") ||
            subjectLower.includes("delivery notification") ||
            subjectLower.includes("returned mail") ||
            subjectLower.includes("message not delivered") ||
            subjectLower.includes("couldn't be delivered") ||
            subjectLower.includes("could not be delivered") ||
            subjectLower.includes("recipient inbox full");

          const hasDeliveryKeywordsInBody =
            bodyText.includes("address not found") ||
            bodyText.includes("wasn't delivered") ||
            bodyText.includes("was not delivered") ||
            bodyText.includes("could not be delivered") ||
            bodyText.includes("couldn't be delivered") ||
            bodyText.includes("user unknown") ||
            bodyText.includes("mailbox not found") ||
            bodyText.includes("does not exist") ||
            bodyText.includes("no such user") ||
            bodyText.includes("550 ") ||
            bodyText.includes("recipient inbox full") ||
            bodyText.includes("message not delivered");

          // Detect bounce if:
          // 1. Sender is mailer-daemon/postmaster AND has any delivery keyword, OR
          // 2. Subject alone contains clear bounce signals (handles Gmail-threaded bounces)
          const isBounceBack =
            (isFromMailerDaemon && (hasDeliveryKeywordsInSubject || hasDeliveryKeywordsInBody)) ||
            hasDeliveryKeywordsInSubject;

          if (isBounceBack) {
            // Extract failed recipient from BOTH subject and body
            const fullSubject = message.subject || "";
            const fullBody = message.body || message.snippet || "";
            const bouncedEmails = extractBouncedRecipients(fullSubject + "\n" + fullBody);
            const bouncedAt = message.date || new Date().toISOString();

            console.log("Bounce-back detected — sender:", senderEmail, "direction:", direction, "subject:", fullSubject.substring(0, 100), "failed recipients:", bouncedEmails);

            for (const failedEmail of bouncedEmails) {
              // Skip if the failed email is the account's own address
              if (failedEmail === emailAccount.email_address?.toLowerCase()) continue;

              // Flag any matching contacts as bounced
              const { data: bouncedClients } = await supabaseAdmin
                .from("clients")
                .select("id")
                .eq("email", failedEmail)
                .neq("email_status", "bounced");

              if (bouncedClients && bouncedClients.length > 0) {
                for (const bc of bouncedClients) {
                  await supabaseAdmin.from("clients").update({
                    email_status: "bounced",
                    email_bounced_at: bouncedAt,
                  }).eq("id", bc.id);
                  console.log(`Auto-flagged client ${bc.id} as bounced (${failedEmail})`);
                }
              }

              // Also mark the most recent outbound email to that address as bounced
              const { data: sentEmails } = await supabaseAdmin
                .from("emails")
                .select("id")
                .eq("user_id", emailAccount.user_id)
                .eq("direction", "outbound")
                .eq("recipient", failedEmail)
                .is("bounced_at", null)
                .order("created_at", { ascending: false })
                .limit(1);

              if (sentEmails && sentEmails.length > 0) {
                await supabaseAdmin.from("emails").update({
                  bounce_type: "hard",
                  bounce_reason: "Address not found (auto-detected from bounce-back)",
                  bounced_at: bouncedAt,
                }).eq("id", sentEmails[0].id);
                console.log(`Marked email ${sentEmails[0].id} as bounced for ${failedEmail}`);
              }
            }
          }
        }

        break;
      }

      // ── Email opened ──
      case "message.opened":
      case "tracking.message_opened":
      case "email.opened": {
        // Nylas v3 CloudEvents: message ID is in data.object.id, NOT data.id (which is the webhook event ID)
        const messageId = eventData.object?.message_id || eventData.object?.id || eventData.message_id || eventData.message?.id;
        console.log("message.opened - messageId:", messageId, "eventData keys:", Object.keys(eventData));
        if (!messageId) {
          console.warn("message.opened - no messageId found in payload");
          break;
        }

        const { data: emails } = await supabaseAdmin
          .from("emails")
          .select("id, opens_count, client_id")
          .eq("external_message_id", messageId)
          .limit(1);

        console.log("message.opened - DB lookup result:", emails?.length, "for messageId:", messageId);

        if (emails && emails.length > 0) {
          const { error: updateErr } = await supabaseAdmin
            .from("emails")
            .update({
              opens_count: (emails[0].opens_count || 0) + 1,
              last_opened_at: new Date().toISOString(),
            })
            .eq("id", emails[0].id);
          console.log("message.opened - update result:", updateErr ? updateErr.message : "success");

          // Mark contact as "verified" when an email is opened
          if (emails[0].client_id) {
            await supabaseAdmin
              .from("clients")
              .update({ email_status: "verified" })
              .eq("id", emails[0].client_id)
              .in("email_status", ["unverified", "active"]);
          }
        }
        break;
      }

      // ── Link clicked ──
      case "message.link_clicked":
      case "tracking.link_clicked":
      case "email.link_clicked": {
        const msgId = eventData.object?.message_id || eventData.object?.id || eventData.message_id || eventData.message?.id;
        if (!msgId) break;

        // Nylas sends ALL links in link_data but only the clicked one(s) in recents.
        // recents[].link_index maps to link_data[index].url
        const linkDataArr: any[] = eventData.object?.link_data || eventData.link_data || [];
        const recentsArr: any[] = eventData.object?.recents || eventData.recents || [];

        // Extract actually clicked URLs using link_index from recents
        let clickedUrls: string[] = [];
        if (recentsArr.length > 0 && linkDataArr.length > 0) {
          for (const r of recentsArr) {
            const idx = parseInt(r.link_index, 10);
            if (!isNaN(idx) && linkDataArr[idx]?.url) {
              clickedUrls.push(linkDataArr[idx].url);
            }
          }
        }

        // Fallback: if no recents, try single URL fields
        if (clickedUrls.length === 0) {
          const singleUrl =
            eventData.object?.link_url ||
            eventData.object?.url ||
            eventData.link_url ||
            eventData.url ||
            null;
          if (singleUrl) clickedUrls.push(singleUrl);
        }

        // Deduplicate
        clickedUrls = [...new Set(clickedUrls)];

        console.log("LINK_CLICKED - msgId:", msgId, "clickedUrls:", clickedUrls);

        const { data: emails } = await supabaseAdmin
          .from("emails")
          .select("id, clicks_count")
          .eq("external_message_id", msgId)
          .limit(1);

        if (emails && emails.length > 0) {
          await supabaseAdmin
            .from("emails")
            .update({
              clicks_count: (emails[0].clicks_count || 0) + 1,
              last_clicked_at: new Date().toISOString(),
            })
            .eq("id", emails[0].id);

          // Store only the actually clicked URL(s)
          const now = new Date().toISOString();
          if (clickedUrls.length > 0) {
            await supabaseAdmin
              .from("email_click_events")
              .insert(clickedUrls.map(url => ({
                email_id: emails[0].id,
                clicked_url: url,
                clicked_at: now,
              })));

            // Apply any tags configured for these clicked URLs to the contact
            try {
              const { data: emailRow } = await supabaseAdmin
                .from("emails")
                .select("client_id")
                .eq("id", emails[0].id)
                .maybeSingle();
              if (emailRow?.client_id) {
                const { data: tagRows } = await supabaseAdmin
                  .from("email_link_tags")
                  .select("tag_id, url")
                  .eq("email_id", emails[0].id)
                  .in("url", clickedUrls);
                const tagIds = [...new Set((tagRows || []).map((r: any) => r.tag_id))];
                if (tagIds.length > 0) {
                  await supabaseAdmin
                    .from("contact_tags")
                    .upsert(
                      tagIds.map(tid => ({ client_id: emailRow.client_id, tag_id: tid })),
                      { onConflict: "client_id,tag_id", ignoreDuplicates: true }
                    );
                  console.log(`Applied ${tagIds.length} tag(s) to client ${emailRow.client_id}`);
                }
              }
            } catch (tagErr) {
              console.error("Failed to apply click tags:", tagErr);
            }
          }
        }
        break;
      }

      // ── Bounce detected ──
      case "message.bounce_detected":
      case "email.bounced": {
        const bouncedMessageId = eventData.object?.message_id || eventData.object?.id || eventData.message_id || eventData.message?.id;
        if (!bouncedMessageId) break;

        const bounceInfo = eventData.object || eventData;
        const bounceReason = bounceInfo.bounce?.message || bounceInfo.reason || eventType;
        const bouncedAt = bounceInfo.date || bounceInfo.created_at || new Date().toISOString();

        const { data: emails } = await supabaseAdmin
          .from("emails")
          .select("id, client_id, recipient")
          .eq("external_message_id", bouncedMessageId)
          .limit(1);

        if (emails && emails.length > 0) {
          await supabaseAdmin
            .from("emails")
            .update({
              bounce_type: "hard",
              bounce_reason: bounceReason,
              bounced_at: bouncedAt,
            })
            .eq("id", emails[0].id);

          console.log(`Marked email ${emails[0].id} as bounced`);

          // Flag the linked contact — by client_id if set, otherwise look up by recipient email
          if (emails[0].client_id) {
            await supabaseAdmin.from("clients").update({
              email_status: "bounced",
              email_bounced_at: bouncedAt,
            }).eq("id", emails[0].client_id);
            console.log(`Flagged client ${emails[0].client_id} as bounced`);
          } else {
            // Fallback: look up contact by recipient email address
            const recipientEmail = (emails[0] as any).recipient;
            if (recipientEmail) {
              // Handle comma-separated BCC recipients
              const recipientList = recipientEmail.split(",").map((e: string) => e.trim()).filter(Boolean);
              for (const rEmail of recipientList) {
                const { data: matchedClients } = await supabaseAdmin
                  .from("clients")
                  .select("id")
                  .eq("email", rEmail)
                  .neq("email_status", "bounced");
                if (matchedClients && matchedClients.length > 0) {
                  for (const mc of matchedClients) {
                    await supabaseAdmin.from("clients").update({
                      email_status: "bounced",
                      email_bounced_at: bouncedAt,
                    }).eq("id", mc.id);
                    console.log(`Flagged client ${mc.id} as bounced via recipient lookup (${rEmail})`);
                  }
                }
              }
            }
          }
        }
        break;
      }

      // ── Send success ──
      case "message.send_success": {
        const msgId = eventData.object?.message_id || eventData.object?.id || eventData.message_id;
        if (!msgId) break;

        const { data: emails } = await supabaseAdmin
          .from("emails")
          .select("id")
          .eq("external_message_id", msgId)
          .limit(1);

        if (emails && emails.length > 0) {
          await supabaseAdmin.from("emails").update({ send_status: "delivered" }).eq("id", emails[0].id);
          console.log(`message.send_success — marked email ${emails[0].id} as delivered`);
        }
        break;
      }

      // ── Send failed ──
      case "message.send_failed": {
        const msgId = eventData.object?.message_id || eventData.object?.id || eventData.message_id;
        if (!msgId) break;

        const failReason = eventData.object?.error?.message || eventData.object?.reason || "Send failed";
        const { data: emails } = await supabaseAdmin
          .from("emails")
          .select("id, client_id, recipient")
          .eq("external_message_id", msgId)
          .limit(1);

        if (emails && emails.length > 0) {
          await supabaseAdmin.from("emails").update({
            send_status: "failed",
            bounce_reason: failReason,
          }).eq("id", emails[0].id);
          console.log(`message.send_failed — marked email ${emails[0].id} as failed`);

          // Flag the contact's email_status so the admin sees a warning
          if (emails[0].client_id) {
            await supabaseAdmin.from("clients").update({
              email_status: "send_failed",
            }).eq("id", emails[0].client_id);
          } else if (emails[0].recipient) {
            const recipientList = (emails[0].recipient as string).split(",").map((e: string) => e.trim()).filter(Boolean);
            for (const rEmail of recipientList) {
              await supabaseAdmin.from("clients").update({ email_status: "send_failed" }).eq("email", rEmail);
            }
          }
        }
        break;
      }

      // ── Thread replied ──
      case "thread.replied": {
        const threadId = eventData.object?.id || eventData.thread_id || eventData.object?.thread_id;
        const accountId = extractGrantId(eventData, payload);

        if (!threadId || !accountId) {
          console.log("thread.replied — missing threadId or accountId");
          break;
        }

        // Find the account
        const { data: account } = await supabaseAdmin
          .from("connected_email_accounts")
          .select("id, user_id, email_address")
          .eq("account_id", accountId)
          .eq("is_active", true)
          .limit(1);

        if (!account || account.length === 0) break;
        const emailAccount = account[0];

        // Mark all emails in this thread as having a reply (update the latest outbound)
        const { data: threadEmails } = await supabaseAdmin
          .from("emails")
          .select("id, client_id")
          .eq("thread_id", threadId)
          .eq("user_id", emailAccount.user_id)
          .eq("direction", "outbound")
          .order("created_at", { ascending: false })
          .limit(1);

        if (threadEmails && threadEmails.length > 0) {
          // A reply means the email was delivered and read — update status
          await supabaseAdmin.from("emails").update({ send_status: "delivered", is_read: true }).eq("id", threadEmails[0].id);
          console.log(`thread.replied — updated outbound email ${threadEmails[0].id}`);
        }
        break;
      }

      // ── Message state changed in the provider (read/unread, star, folder move) ──
      case "message.updated": {
        const obj = eventData.object || eventData;
        const messageId = obj.id || obj.message_id;
        const accountId = extractGrantId(eventData, payload);
        if (!messageId || !accountId) break;

        const { data: account } = await supabaseAdmin
          .from("connected_email_accounts")
          .select("id, user_id")
          .eq("account_id", accountId)
          .eq("is_active", true)
          .limit(1);
        if (!account || account.length === 0) break;
        const acctRow = account[0];

        const { data: emails } = await supabaseAdmin
          .from("emails")
          .select("id")
          .eq("external_message_id", messageId)
          .eq("account_id", acctRow.id)
          .limit(1);
        if (!emails || emails.length === 0) break;

        const emailId = emails[0].id;
        await supabaseAdmin.from("emails").update({
          is_read: obj.unread === undefined ? undefined : !obj.unread,
          is_starred: obj.starred,
          provider_updated_at: new Date().toISOString(),
        }).eq("id", emailId);

        const providerFolderIds = extractFolderIds(obj);
        if (providerFolderIds.length > 0) {
          try { await setEmailFolders(supabaseAdmin, emailId, acctRow.id, providerFolderIds); } catch (e) { console.warn("setEmailFolders failed:", e); }
        }
        break;
      }

      // ── Message deleted in the provider ──
      case "message.deleted":
      case "message.trashed": {
        const obj = eventData.object || eventData;
        const messageId = obj.id || obj.message_id;
        if (!messageId) break;

        await supabaseAdmin
          .from("emails")
          .update({ is_trashed: true, provider_updated_at: new Date().toISOString() })
          .eq("external_message_id", messageId);
        break;
      }

      // ── Folder / label created/updated/deleted ──
      case "folder.created":
      case "folder.updated":
      case "label.created":
      case "label.updated": {
        const obj = eventData.object || eventData;
        const accountId = extractGrantId(eventData, payload);
        if (!obj?.id || !accountId) break;

        const { data: account } = await supabaseAdmin
          .from("connected_email_accounts")
          .select("id")
          .eq("account_id", accountId)
          .eq("is_active", true)
          .limit(1);
        if (account && account.length > 0) {
          try { await upsertFolder(supabaseAdmin, account[0].id, obj); } catch (e) { console.warn("upsertFolder failed:", e); }
        }
        break;
      }

      case "folder.deleted":
      case "label.deleted": {
        const obj = eventData.object || eventData;
        const accountId = extractGrantId(eventData, payload);
        if (!obj?.id || !accountId) break;
        const { data: account } = await supabaseAdmin
          .from("connected_email_accounts")
          .select("id")
          .eq("account_id", accountId)
          .limit(1);
        if (account && account.length > 0) {
          await supabaseAdmin
            .from("email_folders")
            .delete()
            .eq("account_id", account[0].id)
            .eq("provider_folder_id", String(obj.id));
        }
        break;
      }

      default:
        console.log("Unhandled webhook event type:", eventType);
    }


    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("email-webhook error:", err);
    return new Response(JSON.stringify({ error: "Webhook processing failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function extractEmail(input: unknown): string {
  if (!input) return "";
  if (Array.isArray(input)) return extractEmail(input[0]);
  if (typeof input === "string") {
    const match = input.match(/<([^>]+)>/);
    return match ? match[1] : input;
  }
  if (typeof input === "object" && input !== null) {
    return (input as any).email || (input as any).address || "";
  }
  return "";
}

/** Extract failed recipient emails from a bounce-back email body */
function extractBouncedRecipients(body: string): string[] {
  const emails = new Set<string>();
  // Common patterns in bounce messages:
  // "wasn't delivered to user@example.com"
  // "delivery to user@example.com has failed"
  // "could not be delivered to: user@example.com"
  // Plain email addresses in the bounce body
  const patterns = [
    /(?:delivered? to|delivery to|recipient|address)[:\s]*<?([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})>?/gi,
    /<?([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})>?\s*(?:was not|wasn't|could not|couldn't|cannot|has failed|not found|does not exist|unknown)/gi,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(body)) !== null) {
      const email = match[1].toLowerCase();
      // Skip mailer-daemon/postmaster addresses
      if (!email.includes("mailer-daemon") && !email.includes("postmaster")) {
        emails.add(email);
      }
    }
  }
  // Fallback: extract all emails from body and filter out system addresses
  if (emails.size === 0) {
    const allEmails = body.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g) || [];
    for (const e of allEmails) {
      const lower = e.toLowerCase();
      if (!lower.includes("mailer-daemon") && !lower.includes("postmaster") && !lower.includes("noreply") && !lower.includes("no-reply")) {
        emails.add(lower);
      }
    }
  }
  return [...emails];
}
