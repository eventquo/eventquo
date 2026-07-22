import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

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

    // Resolve recipients: unique contacts across selected lists
    const { data: members } = await supabase
      .from("newsletter_list_members")
      .select("contact_id, clients:contact_id(id, email, first_name, last_name)")
      .in("list_id", nl.list_ids);

    const seen = new Set<string>();
    const recipients: { client_id: string; email: string; sort_order: number }[] = [];
    let i = 0;
    for (const m of (members as any[]) || []) {
      const c = m.clients;
      if (!c?.email) continue;
      const key = String(c.email).trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      recipients.push({ client_id: c.id, email: String(c.email).trim(), sort_order: i++ });
    }

    // Filter out suppressed / unsubscribed
    if (recipients.length > 0) {
      const emails = recipients.map((r) => r.email.toLowerCase());
      const { data: suppressed } = await supabase.from("suppressed_emails").select("email").in("email", emails);
      const supSet = new Set(((suppressed as any[]) || []).map((s) => String(s.email).toLowerCase()));
      if (supSet.size > 0) {
        for (let k = recipients.length - 1; k >= 0; k--) {
          if (supSet.has(recipients[k].email.toLowerCase())) recipients.splice(k, 1);
        }
      }
    }

    if (recipients.length === 0) throw new Error("No valid recipients");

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
      created_by: nl.created_by,
    }).select("id").single();
    if (batchErr || !batchRow) throw batchErr || new Error("Failed to create batch");
    const batchId = batchRow.id;

    // Insert recipients in chunks
    const CHUNK = 500;
    for (let k = 0; k < recipients.length; k += CHUNK) {
      const chunk = recipients.slice(k, k + CHUNK).map((r) => ({
        batch_id: batchId, org_id: nl.org_id, client_id: r.client_id,
        email: r.email, sort_order: r.sort_order, status: "pending",
      }));
      const { error: insErr } = await supabase.from("email_batch_recipients").insert(chunk);
      if (insErr) throw insErr;
    }

    // Compute next_run for recurring
    let next_run_at: string | null = null;
    let nextStatus = "sent";
    if (nl.schedule_type === "recurring" && nl.recurrence) {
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
    }).eq("id", newsletter_id);

    await supabase.from("newsletter_runs").insert({
      newsletter_id, org_id: nl.org_id, batch_id: batchId,
      recipient_count: recipients.length, status: "sent",
    });

    // Kick off background sender
    supabase.functions.invoke("process-batch-send", { body: { batch_id: batchId } }).catch(() => {});

    return new Response(JSON.stringify({ ok: true, batch_id: batchId, recipient_count: recipients.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("send-newsletter error:", err);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
