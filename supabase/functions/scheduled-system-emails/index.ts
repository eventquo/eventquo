// Daily cron job: scans for pending invoices due in ~3 days, overdue invoices,
// and unopened booking links >3 days old, then dispatches the matching system
// emails to the relevant clients. Idempotent within a 24-hour window via
// metadata stored in email_send_log.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sendSystemEmail } from "../_shared/system-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SITE_URL = Deno.env.get("APP_URL") || "https://app.eventquo.com";

function fmtAmount(n: number) {
  return `$${n.toFixed(2)}`;
}

function fmtDate(d: string | null) {
  if (!d) return "";
  try {
    return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  } catch {
    return d;
  }
}

async function alreadySentToday(
  supabase: ReturnType<typeof createClient>,
  templateName: string,
  recipient: string,
  identifier: string,
): Promise<boolean> {
  const since = new Date(Date.now() - 22 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("email_send_log")
    .select("id, metadata")
    .eq("template_name", templateName)
    .eq("recipient_email", recipient)
    .gte("created_at", since);
  if (!data || data.length === 0) return false;
  return data.some((row: any) => row?.metadata?.identifier === identifier);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const stats = { invoice_due_reminder: 0, invoice_overdue: 0, booking_link_reminder: 0, errors: 0 };

  try {
    const today = new Date();
    const todayISO = today.toISOString().slice(0, 10);
    const threeDaysFromNow = new Date(today.getTime() + 3 * 86400 * 1000).toISOString().slice(0, 10);
    const yesterday = new Date(today.getTime() - 1 * 86400 * 1000).toISOString().slice(0, 10);

    // --- 1. Invoice Due Reminder (due in exactly 3 days) ---
    const { data: dueSoon } = await supabase
      .from("payments")
      .select("id, amount, due_date, client_id, clients(first_name, email, org_id)")
      .eq("status", "pending")
      .eq("due_date", threeDaysFromNow);

    for (const p of dueSoon || []) {
      const c = (p as any).clients;
      if (!c?.email || !c?.org_id) continue;
      if (await alreadySentToday(supabase, "invoice_due_reminder", c.email, p.id)) continue;
      const r = await sendSystemEmail({
        org_id: c.org_id,
        email_key: "invoice_due_reminder",
        to: c.email,
        tokens: {
          client_first_name: c.first_name,
          amount: fmtAmount(Number(p.amount)),
          due_date: fmtDate(p.due_date),
          action_link: `${SITE_URL}/my-trips`,
        },
        supabase,
      });
      if (r.success && !r.skipped) stats.invoice_due_reminder++;
      // Stamp identifier in log so dedup works
      await supabase.from("email_send_log").insert({
        template_name: "invoice_due_reminder",
        recipient_email: c.email,
        status: r.success ? "stamped" : "skipped",
        metadata: { identifier: p.id, dispatch: true },
      });
    }

    // --- 2. Invoice Overdue (due_date was yesterday, still pending) ---
    const { data: overdue } = await supabase
      .from("payments")
      .select("id, amount, due_date, client_id, clients(first_name, email, org_id)")
      .eq("status", "pending")
      .eq("due_date", yesterday);

    for (const p of overdue || []) {
      const c = (p as any).clients;
      if (!c?.email || !c?.org_id) continue;
      if (await alreadySentToday(supabase, "invoice_overdue", c.email, p.id)) continue;
      const r = await sendSystemEmail({
        org_id: c.org_id,
        email_key: "invoice_overdue",
        to: c.email,
        tokens: {
          client_first_name: c.first_name,
          amount: fmtAmount(Number(p.amount)),
          due_date: fmtDate(p.due_date),
          action_link: `${SITE_URL}/my-trips`,
        },
        supabase,
      });
      if (r.success && !r.skipped) stats.invoice_overdue++;
      await supabase.from("email_send_log").insert({
        template_name: "invoice_overdue",
        recipient_email: c.email,
        status: r.success ? "stamped" : "skipped",
        metadata: { identifier: p.id, dispatch: true },
      });
    }

    // --- 3. Booking link reminder (active, unopened, tapering 3-30 days) ---
    // Taper: daily for the first 3 days (days 3-5), then every 3 days
    // (days 6-13), then weekly (days 14-30). Stops after 30 days, and never
    // goes out for cancelled/lost/completed or deleted events.
    const threeDaysAgoISO = new Date(today.getTime() - 3 * 86400 * 1000).toISOString();
    const thirtyDaysAgoISO = new Date(today.getTime() - 30 * 86400 * 1000).toISOString();
    const DEAD_TRIP_STATUSES = ["cancelled", "lost", "complete", "completed"];
    const { data: bookings } = await supabase
      .from("booking_links")
      .select("id, token, org_id, trip_id, created_at, viewed_at")
      .eq("status", "active")
      .is("viewed_at", null)
      .lte("created_at", threeDaysAgoISO)
      .gte("created_at", thirtyDaysAgoISO);

    const isReminderDay = (daysOld: number): boolean => {
      if (daysOld >= 3 && daysOld <= 5) return true; // daily
      if (daysOld > 5 && daysOld < 14) return daysOld % 3 === 0; // every 3 days
      if (daysOld >= 14 && daysOld <= 30) return daysOld % 7 === 0; // weekly
      return false;
    };

    for (const bl of bookings || []) {
      if (!bl.trip_id) continue;
      const ageDays = Math.floor((today.getTime() - new Date(bl.created_at).getTime()) / 86400 * 1000);
      if (!isReminderDay(ageDays)) continue;
      const { data: trip } = await supabase
        .from("trips")
        .select("client_id, status, clients(first_name, email)")
        .eq("id", bl.trip_id)
        .maybeSingle();
      // Event deleted
      if (!trip) continue;
      // Event cancelled / lost / finished
      if (DEAD_TRIP_STATUSES.includes(String((trip as any).status || "").toLowerCase())) continue;
      const c = (trip as any)?.clients;
      if (!c?.email) continue;
      if (await alreadySentToday(supabase, "booking_link_reminder", c.email, bl.id)) continue;
      const r = await sendSystemEmail({
        org_id: bl.org_id,
        email_key: "booking_link_reminder",
        to: c.email,
        tokens: {
          client_first_name: c.first_name,
          action_link: `${SITE_URL}/booking/${bl.token}`,
        },
        supabase,
      });
      if (r.success && !r.skipped) stats.booking_link_reminder++;
      await supabase.from("email_send_log").insert({
        template_name: "booking_link_reminder",
        recipient_email: c.email,
        status: r.success ? "stamped" : "skipped",
        metadata: { identifier: bl.id, dispatch: true },
      });
    }

    return new Response(JSON.stringify({ ok: true, stats, ranAt: todayISO }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[scheduled-system-emails] error:", err);
    stats.errors++;
    return new Response(JSON.stringify({ ok: false, stats, error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
