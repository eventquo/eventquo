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
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { appointment_id, summary, start_time, end_time, guest_email, create_meet } =
      await req.json();

    if (!appointment_id || !start_time || !end_time) {
      return new Response(
        JSON.stringify({ error: "appointment_id, start_time, and end_time are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Look up the appointment to find the host (works for both authed and public bookings)
    const { data: apt, error: aptErr } = await supabaseAdmin
      .from("appointments")
      .select("host_user_id, booking_page_id, guest_email")
      .eq("id", appointment_id)
      .single();

    if (aptErr || !apt) {
      return new Response(
        JSON.stringify({ error: "Appointment not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get the HOST's Google calendar connection (not the caller's)
    const { data: conn } = await supabaseAdmin
      .from("calendar_connections")
      .select("*")
      .eq("user_id", apt.host_user_id)
      .eq("provider", "google")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (!conn) {
      return new Response(
        JSON.stringify({
          error:
            "Host has no Google Calendar connected. Connect Google Calendar in Settings > Integrations to send calendar invites.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let accessToken = conn.access_token;

    // Refresh if expired
    if (conn.token_expires_at && new Date(conn.token_expires_at) < new Date()) {
      if (!conn.refresh_token) {
        return new Response(
          JSON.stringify({ error: "Google token expired and no refresh token available" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const refreshRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
          client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
          refresh_token: conn.refresh_token,
          grant_type: "refresh_token",
        }),
      });

      if (!refreshRes.ok) {
        const errText = await refreshRes.text();
        console.error("Failed to refresh Google token:", errText);
        return new Response(
          JSON.stringify({ error: "Failed to refresh Google token" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const refreshed = await refreshRes.json();
      accessToken = refreshed.access_token;

      const updateData: Record<string, unknown> = {
        access_token: refreshed.access_token,
        token_expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      };
      if (refreshed.refresh_token) updateData.refresh_token = refreshed.refresh_token;
      await supabaseAdmin.from("calendar_connections").update(updateData).eq("id", conn.id);
    }

    const finalGuestEmail = guest_email || apt.guest_email;

    // Create a Google Calendar event. Optionally request a Meet link via conferenceData.
    const calendarEvent: Record<string, unknown> = {
      summary: summary || "Appointment",
      start: { dateTime: start_time, timeZone: "UTC" },
      end: { dateTime: end_time, timeZone: "UTC" },
      attendees: finalGuestEmail ? [{ email: finalGuestEmail }] : [],
    };

    // Default to creating a Meet link unless explicitly disabled
    const wantMeet = create_meet !== false;
    if (wantMeet) {
      calendarEvent.conferenceData = {
        createRequest: {
          requestId: appointment_id,
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      };
    }

    const calRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=${wantMeet ? 1 : 0}&sendUpdates=all`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(calendarEvent),
      }
    );

    if (!calRes.ok) {
      const errText = await calRes.text();
      console.error("Google Calendar API error:", errText);
      return new Response(
        JSON.stringify({ error: "Failed to create Google Calendar event", details: errText }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const calData = await calRes.json();
    const meetLink =
      calData.hangoutLink || calData.conferenceData?.entryPoints?.[0]?.uri || null;

    // Save meeting link to appointment
    if (meetLink) {
      await supabaseAdmin
        .from("appointments")
        .update({ meeting_link: meetLink, updated_at: new Date().toISOString() })
        .eq("id", appointment_id);
    }

    return new Response(
      JSON.stringify({
        meeting_link: meetLink,
        google_event_id: calData.id,
        invite_sent: true,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("create-meet-link error:", message);
    return new Response(
      JSON.stringify({ error: message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
