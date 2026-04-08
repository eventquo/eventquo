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
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing auth");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const supabaseAuth = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabaseAuth.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    const { appointment_id, summary, start_time, end_time, guest_email } = await req.json();

    if (!appointment_id || !start_time || !end_time) {
      return new Response(
        JSON.stringify({ error: "appointment_id, start_time, and end_time are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get user's Google calendar connection
    const { data: conn } = await supabaseAdmin
      .from("calendar_connections")
      .select("*")
      .eq("user_id", user.id)
      .eq("provider", "google")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (!conn) {
      return new Response(
        JSON.stringify({ error: "No Google calendar connected. Connect Google Calendar in Settings > Integrations to auto-generate Meet links." }),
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

    // Create a Google Calendar event with conferenceData to generate a Meet link
    const calendarEvent = {
      summary: summary || "Appointment",
      start: { dateTime: start_time, timeZone: "UTC" },
      end: { dateTime: end_time, timeZone: "UTC" },
      attendees: guest_email ? [{ email: guest_email }] : [],
      conferenceData: {
        createRequest: {
          requestId: appointment_id,
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      },
    };

    const calRes = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all",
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
        JSON.stringify({ error: "Failed to create Google Calendar event" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const calData = await calRes.json();
    const meetLink = calData.hangoutLink || calData.conferenceData?.entryPoints?.[0]?.uri || null;

    // Save meeting link to appointment
    if (meetLink) {
      await supabaseAdmin
        .from("appointments")
        .update({ meeting_link: meetLink, updated_at: new Date().toISOString() })
        .eq("id", appointment_id);
    }

    return new Response(
      JSON.stringify({ meeting_link: meetLink, google_event_id: calData.id }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
