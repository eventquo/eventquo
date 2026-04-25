import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { action, token, start_time, end_time, cancellation_reason } =
      await req.json();

    if (!token || typeof token !== "string") {
      return new Response(
        JSON.stringify({ error: "Missing or invalid token" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Lookup appointment by manage_token
    const { data: apt, error: lookupErr } = await supabase
      .from("appointments")
      .select(
        "id, guest_name, guest_email, guest_phone, start_time, end_time, status, booking_page_id, notes, intake_responses, cancellation_reason"
      )
      .eq("manage_token", token)
      .single();

    if (lookupErr || !apt) {
      return new Response(
        JSON.stringify({ error: "Appointment not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "lookup") {
      // Also fetch booking page info
      const { data: page } = await supabase
        .from("booking_pages")
        .select("title, duration_minutes, color, meeting_type, slug, min_notice_hours, max_advance_days, buffer_minutes")
        .eq("id", apt.booking_page_id)
        .single();

      // Fetch availability
      const { data: avail } = await supabase
        .from("availability_schedules")
        .select("day_of_week, start_time, end_time, is_available")
        .eq("booking_page_id", apt.booking_page_id)
        .order("day_of_week");

      // Fetch existing appointments for conflict checking (exclude this one)
      const { data: existingAppts } = await supabase
        .from("appointments")
        .select("start_time, end_time")
        .eq("booking_page_id", apt.booking_page_id)
        .eq("status", "confirmed")
        .neq("id", apt.id);

      return new Response(
        JSON.stringify({
          appointment: apt,
          booking_page: page,
          availability: avail || [],
          existing_appointments: existingAppts || [],
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "reschedule") {
      if (!start_time || !end_time) {
        return new Response(
          JSON.stringify({ error: "start_time and end_time are required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (apt.status === "cancelled") {
        return new Response(
          JSON.stringify({ error: "Cannot reschedule a cancelled appointment" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error: updateErr } = await supabase
        .from("appointments")
        .update({ start_time, end_time, updated_at: new Date().toISOString() })
        .eq("id", apt.id);

      if (updateErr) {
        return new Response(
          JSON.stringify({ error: updateErr.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "cancel") {
      if (apt.status === "cancelled") {
        return new Response(
          JSON.stringify({ error: "Already cancelled" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error: updateErr } = await supabase
        .from("appointments")
        .update({
          status: "cancelled",
          cancelled_at: new Date().toISOString(),
          cancellation_reason: cancellation_reason || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", apt.id);

      if (updateErr) {
        return new Response(
          JSON.stringify({ error: updateErr.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Unknown action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
