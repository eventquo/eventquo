import { createClient } from "npm:@supabase/supabase-js@2.49.1";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { newsletter_id } = await req.json();
    if (!newsletter_id) throw new Error("newsletter_id required");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: nl, error: nlErr } = await supabase.from("newsletters").select("*").eq("id", newsletter_id).maybeSingle();
    if (nlErr || !nl) throw new Error("Newsletter not found");
    if (!nl.subject) throw new Error("Subject required");
    if (!nl.html_body) throw new Error("Design required — open the designer and save");
    if (!nl.list_ids || nl.list_ids.length === 0) throw new Error("Pick at least one list");

    // Resolve recipient pool: use pending queue if this is a continuation, else full audience
    let contactIds: string[] = Array.isArray(nl.pending_contact_ids) ? nl.pending_contact_ids : [];
    const isContinuation = contactIds.length > 0;

    if (!isContinuation) {
      const { data: members } = await supabase
        .from("newsletter_list_members")
        .select("contact_id")
        .in("list_id", nl.list_ids);
      const seen = new Set<string>();
      for (const m of (members as any[]) || []) {
        if (m.contact_id && !seen.has(m.contact_id)) {
          seen.add(m.contact_id);
          contactIds.push(m.contact_id);
        }
      }
    }

    if (contactIds.length === 0) throw new Error("No recipients");

    // Load contact emails (chunk IN queries at 1000 each)
    const contactMap = new Map<string, string>();
    const CHUNK_IN = 100;
    for (let i = 0; i < contactIds.length; i += CHUNK_IN) {
      const slice = contactIds.slice(i, i + CHUNK_IN);
      const { data: rows, error: cErr } = await supabase.from("clients").select("id, email").in("id", slice);
      if (cErr) throw new Error(`Failed to load contacts: ${cErr.message}`);
      for (const r of (rows as any[]) || []) {
        if (r.email) contactMap.set(r.id, String(r.email).trim());
      }
    }

    // Build ordered recipient list, dedupe emails, drop suppressed
    const emailsToCheck = Array.from(new Set(Array.from(contactMap.values()).map((e) => e.toLowerCase())));
    const supSet = new Set<string>();
    for (let i = 0; i < emailsToCheck.length; i += CHUNK_IN) {
      const slice = emailsToCheck.slice(i, i + CHUNK_IN);
      const { data: sup, error: sErr } = await supabase.from("suppressed_emails").select("email").in("email", slice);
      if (sErr) console.error("suppression lookup failed", sErr.message);
      for (const s of (sup as any[]) || []) supSet.add(String(s.email).toLowerCase());
    }

    const validContactIds: string[] = [];
    const seenEmails = new Set<string>();
    for (const cid of contactIds) {
      const em = contactMap.get(cid);
      if (!em) continue;
      const key = em.toLowerCase();
      if (seenEmails.has(key) || supSet.has(key)) continue;
      seenEmails.add(key);
      validContactIds.push(cid);
    }

    if (validContactIds.length === 0) throw new Error("No valid recipients (all suppressed or missing email)");

    // Apply daily cap
    const dailyCap = nl.daily_send_limit && nl.daily_send_limit > 0 ? nl.daily_send_limit : validContactIds.length;
    const todayContactIds = validContactIds.slice(0, dailyCap);
    const remainingContactIds = validContactIds.slice(dailyCap);

    const recipients = todayContactIds.map((cid, idx) => ({
      client_id: cid,
      email: contactMap.get(cid)!,
      sort_order: idx,
    }));

    // Create batch
    const { data: batchRow, error: batchErr } = await supabase.from("email_batches").insert({
      org_id: nl.org_id,
      subject: nl.subject,
      body: nl.html_body,
      preview_text: nl.preview_text,
      sender_user_id: nl.created_by,
      total_count: recipients.length,
      sent_count: 0,
      status: "queued",
      throttle_hours: nl.slow_send_enabled && nl.slow_send_hours > 0 ? nl.slow_send_hours : null,
      created_by: nl.created_by,
    }).select("id").single();
    if (batchErr || !batchRow) throw batchErr || new Error("Failed to create batch");
    const batchId = batchRow.id;

    const CHUNK = 500;
    for (let k = 0; k < recipients.length; k += CHUNK) {
      const chunk = recipients.slice(k, k + CHUNK).map((r) => ({
        batch_id: batchId, org_id: nl.org_id, client_id: r.client_id,
        email: r.email, sort_order: r.sort_order, status: "pending",
      }));
      const { error: insErr } = await supabase.from("email_batch_recipients").insert(chunk);
      if (insErr) throw insErr;
    }

    // Determine next run + status
    let next_run_at: string | null = null;
    let nextStatus = "sent";

    if (remainingContactIds.length > 0) {
      // More to send tomorrow (same time-of-day if scheduled, else now+24h)
      const base = nl.next_run_at ? new Date(nl.next_run_at) : new Date();
      base.setDate(base.getDate() + 1);
      next_run_at = base.toISOString();
      nextStatus = "scheduled";
    } else if (nl.schedule_type === "recurring" && nl.recurrence) {
      const freq = nl.recurrence.frequency || "weekly";
      const interval = Math.max(1, nl.recurrence.interval || 1);
      const base = nl.next_run_at ? new Date(nl.next_run_at) : new Date();
      const nx = new Date(base);
      if (freq === "daily") nx.setDate(nx.getDate() + interval);
      else if (freq === "weekly") nx.setDate(nx.getDate() + 7 * interval);
      else if (freq === "monthly") nx.setMonth(nx.getMonth() + interval);
      next_run_at = nx.toISOString();
      nextStatus = "scheduled";
    }

    await supabase.from("newsletters").update({
      status: nextStatus,
      last_batch_id: batchId,
      last_run_at: new Date().toISOString(),
      next_run_at,
      pending_contact_ids: remainingContactIds,
    }).eq("id", newsletter_id);

    await supabase.from("newsletter_runs").insert({
      newsletter_id, org_id: nl.org_id, batch_id: batchId,
      recipient_count: recipients.length, status: "sent",
    });

    supabase.functions.invoke("process-batch-send", { body: { batch_id: batchId } }).catch(() => {});

    return new Response(JSON.stringify({
      ok: true,
      batch_id: batchId,
      recipient_count: recipients.length,
      remaining: remainingContactIds.length,
      next_run_at,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("send-newsletter error:", err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
