import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { isOrgAutomatedEmailsPaused } from "../_shared/automated-emails-paused.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * send-itinerary-reminders
 * Cron-driven dispatcher. Finds itinerary_reminders whose scheduled fire time
 * (event.start_time + offset_minutes) falls within the last execution window
 * and have not been sent yet. Sends via Email (Resend) or SMS (Twilio).
 *
 * Body: { windowMinutes?: number } — defaults to 5
 */

interface ReminderRow {
  id: string;
  org_id: string;
  trip_id: string;
  block_event_id: string | null;
  block_id: string | null;
  channel: "email" | "sms";
  offset_minutes: number;
  recipients: any;
  template: string | null;
  is_active: boolean;
  last_sent_at: string | null;
}

const fmtTime = (iso: string) => new Date(iso).toLocaleString("en-US", {
  weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  const body = await req.json().catch(() => ({}));
  const windowMin = Number(body?.windowMinutes ?? 5);

  const { data: reminders } = await (supabase.from("itinerary_reminders" as any) as any)
    .select("*")
    .eq("is_active", true);

  const list = (reminders || []) as ReminderRow[];
  let sent = 0;
  let skipped = 0;
  const errors: string[] = [];
  const now = new Date();
  const resendKey = Deno.env.get("RESEND_API_KEY");

  for (const r of list) {
    try {
      // Resolve event timing
      let eventTimeUTC: Date | null = null;
      let eventTitle = "Reminder";
      let tripName = "";

      if (r.block_event_id) {
        const { data: ev } = await (supabase.from("block_events" as any) as any)
          .select("id, title, start_time, item_date, block_id, itinerary_blocks(item_date, trip_id, title)")
          .eq("id", r.block_event_id).maybeSingle();
        if (!ev) { skipped++; continue; }
        const date = (ev as any).item_date || (ev as any).itinerary_blocks?.item_date;
        if (!date || !ev.start_time) { skipped++; continue; }
        eventTimeUTC = new Date(`${date}T${ev.start_time}`);
        eventTitle = ev.title || (ev as any).itinerary_blocks?.title || "Reminder";
      } else if (r.block_id) {
        const { data: bl } = await (supabase.from("itinerary_blocks" as any) as any)
          .select("id, title, start_time, item_date, trip_id").eq("id", r.block_id).maybeSingle();
        if (!bl || !bl.item_date || !bl.start_time) { skipped++; continue; }
        eventTimeUTC = new Date(`${bl.item_date}T${bl.start_time}`);
        eventTitle = bl.title || "Reminder";
      } else { skipped++; continue; }

      // Get trip name
      const { data: trip } = await supabase.from("trips").select("name").eq("id", r.trip_id).maybeSingle();
      tripName = trip?.name || "";

      const fireAt = new Date(eventTimeUTC.getTime() + r.offset_minutes * 60_000);
      const diffMin = (now.getTime() - fireAt.getTime()) / 60_000;
      // Fire if within window (already passed by 0..windowMin minutes)
      if (diffMin < 0 || diffMin > windowMin) { skipped++; continue; }
      // Don't resend if already sent for this fire
      if (r.last_sent_at && (now.getTime() - new Date(r.last_sent_at).getTime()) < 60 * 60_000) {
        skipped++; continue;
      }

      const recipients: string[] = Array.isArray(r.recipients) ? r.recipients : [];
      if (recipients.length === 0) { skipped++; continue; }

      const subject = `Reminder: ${eventTitle}`;
      const text = (r.template?.trim()) ||
        `Heads up — "${eventTitle}"${tripName ? ` (${tripName})` : ""} starts ${fmtTime(eventTimeUTC.toISOString())}.`;

      if (r.channel === "email") {
        if (!resendKey) throw new Error("RESEND_API_KEY missing");
        if (await isOrgAutomatedEmailsPaused(r.org_id, supabase)) { skipped++; continue; }
        for (const to of recipients) {
          const html = `<div style="font-family:Arial,sans-serif;color:#1a1a1a;max-width:560px;margin:auto">
            <h2 style="font-size:18px;margin:0 0 8px">${subject}</h2>
            <p style="font-size:14px;line-height:1.5;color:#444">${text.replace(/\n/g, "<br/>")}</p>
            <p style="font-size:12px;color:#888;margin-top:24px">Sent automatically by EventQuo.</p>
          </div>`;
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${resendKey}` },
            body: JSON.stringify({
              from: "EventQuo <notifications@notify.eventquo.com>",
              to: [to], subject, html,
            }),
          });
          if (!res.ok) errors.push(`email ${to}: ${await res.text()}`);
          else sent++;
        }
      } else if (r.channel === "sms") {
        const { data: tw } = await (supabase.from("org_twilio_connections" as any) as any)
          .select("account_sid, auth_token, phone_number")
          .eq("org_id", r.org_id).eq("is_active", true).maybeSingle();
        if (!tw) { skipped++; continue; }
        for (const to of recipients) {
          const params = new URLSearchParams({ To: to, From: tw.phone_number, Body: text });
          const res = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${tw.account_sid}/Messages.json`,
            {
              method: "POST",
              headers: {
                Authorization: "Basic " + btoa(`${tw.account_sid}:${tw.auth_token}`),
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: params,
            }
          );
          if (!res.ok) errors.push(`sms ${to}: ${await res.text()}`);
          else sent++;
        }
      }

      await (supabase.from("itinerary_reminders" as any) as any)
        .update({ last_sent_at: now.toISOString() }).eq("id", r.id);

      // Activity log
      await (supabase.from("itinerary_activity" as any) as any).insert({
        org_id: r.org_id, trip_id: r.trip_id, block_event_id: r.block_event_id, block_id: r.block_id,
        actor_role: "system", action: `reminder_${r.channel}_sent`,
        payload: { recipients: recipients.length, title: eventTitle },
      });
    } catch (e) {
      errors.push(`reminder ${r.id}: ${(e as Error).message}`);
    }
  }

  return new Response(JSON.stringify({ scanned: list.length, sent, skipped, errors }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
