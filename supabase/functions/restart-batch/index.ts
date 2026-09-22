// Cancels a paused/stopped email batch and creates a fresh batch containing
// only the recipients who have not been sent to yet, using an updated template.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } },
    );

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const { data: userData } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    const user = userData?.user;
    if (!user) return json({ error: "Unauthorized" }, 401);

    const { batch_id, subject, body, preview_text } = await req.json();
    if (!batch_id) return json({ error: "batch_id required" }, 400);

    const { data: batch } = await supabase
      .from("email_batches")
      .select("id, org_id, subject, body, preview_text, sender_user_id, throttle_hours, created_by")
      .eq("id", batch_id)
      .maybeSingle();
    if (!batch) return json({ error: "Batch not found" }, 404);

    const { data: roles } = await supabase
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", user.id);
    const allowed = (roles ?? []).some((r: any) =>
      r.role === "super_admin" || (r.org_id === batch.org_id && (r.role === "admin" || r.role === "owner"))
    );
    if (!allowed) return json({ error: "Forbidden" }, 403);

    // Remaining recipients = everyone not successfully sent
    const { data: remaining, error: remErr } = await supabase
      .from("email_batch_recipients")
      .select("client_id, email, sort_order, status")
      .eq("batch_id", batch_id)
      .in("status", ["pending", "skipped"])
      .order("sort_order", { ascending: true });
    if (remErr) throw remErr;

    const seen = new Set<string>();
    const recipients = ((remaining as any[]) || []).filter((r) => {
      const key = String(r.email || "").toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    if (recipients.length === 0) return json({ error: "Everyone in this batch has already been emailed" }, 400);

    const newSubject = (subject ?? batch.subject) || "";
    const newBody = (body ?? batch.body) || "";
    if (!newBody) return json({ error: "Email content is empty" }, 400);

    const { data: newBatch, error: nbErr } = await supabase.from("email_batches").insert({
      org_id: batch.org_id,
      subject: newSubject,
      body: newBody,
      preview_text: preview_text ?? batch.preview_text,
      sender_user_id: batch.sender_user_id,
      total_count: recipients.length,
      sent_count: 0,
      status: "queued",
      throttle_hours: batch.throttle_hours,
      created_by: batch.created_by || user.id,
    }).select("id").single();
    if (nbErr || !newBatch) throw nbErr || new Error("Failed to create batch");

    const CHUNK = 500;
    for (let i = 0; i < recipients.length; i += CHUNK) {
      const chunk = recipients.slice(i, i + CHUNK).map((r, idx) => ({
        batch_id: newBatch.id,
        org_id: batch.org_id,
        client_id: r.client_id,
        email: r.email,
        sort_order: i + idx,
        status: "pending",
      }));
      const { error: insErr } = await supabase.from("email_batch_recipients").insert(chunk);
      if (insErr) throw insErr;
    }

    // Retire the old batch
    await supabase.from("email_batch_recipients")
      .update({ status: "skipped", error: "Replaced by updated send" })
      .eq("batch_id", batch_id).eq("status", "pending");
    await supabase.from("email_batches")
      .update({ status: "cancelled", completed_at: new Date().toISOString() })
      .eq("id", batch_id);

    // Point any newsletter that produced this batch at the new one
    await supabase.from("newsletters")
      .update({ last_batch_id: newBatch.id, subject: newSubject, html_body: newBody })
      .eq("last_batch_id", batch_id);

    supabase.functions.invoke("process-batch-send", { body: { batch_id: newBatch.id } }).catch(() => {});

    return json({ ok: true, batch_id: newBatch.id, recipient_count: recipients.length });
  } catch (err) {
    console.error("restart-batch error:", err);
    return json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});
