import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function refreshGoogleToken(refreshToken: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("GOOGLE_CLIENT_ID")!,
      client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) return null;
  return await res.json();
}

async function refreshOutlookToken(refreshToken: string) {
  const res = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: Deno.env.get("MICROSOFT_CLIENT_ID")!,
      client_secret: Deno.env.get("MICROSOFT_CLIENT_SECRET")!,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: "offline_access Calendars.Read",
    }),
  });
  if (!res.ok) return null;
  return await res.json();
}

interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  all_day: boolean;
  provider: string;
  calendar_email: string | null;
  description: string | null;
  attendee_emails: string[];
  organizer_email: string | null;
}

async function getGoogleEvents(accessToken: string, timeMin: string, timeMax: string, email: string | null): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin,
    timeMax,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
  });

  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    console.error("Google Events error:", await res.text());
    return [];
  }

  const data = await res.json();
  return (data.items || [])
    .filter((e: any) => e.status !== "cancelled")
    .map((e: any) => ({
      id: e.id,
      title: e.summary || "(No title)",
      start: e.start?.dateTime || e.start?.date || "",
      end: e.end?.dateTime || e.end?.date || "",
      all_day: !e.start?.dateTime,
      provider: "google",
      calendar_email: email,
      description: e.description || null,
      attendee_emails: Array.isArray(e.attendees)
        ? e.attendees
            .map((attendee: any) => attendee?.email?.toLowerCase?.().trim?.())
            .filter((attendeeEmail: string | undefined): attendeeEmail is string => Boolean(attendeeEmail))
        : [],
      organizer_email: e.organizer?.email?.toLowerCase?.().trim?.() || null,
    }));
}

async function getOutlookEvents(accessToken: string, timeMin: string, timeMax: string, email: string | null): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    startDateTime: timeMin,
    endDateTime: timeMax,
    $select: "id,subject,bodyPreview,attendees,organizer,start,end,isAllDay,showAs",
    $orderby: "start/dateTime",
    $top: "250",
  });

  const res = await fetch(`https://graph.microsoft.com/v1.0/me/calendarview?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    console.error("Outlook Events error:", await res.text());
    return [];
  }

  const data = await res.json();
  return (data.value || []).map((e: any) => ({
    id: e.id,
    title: e.subject || "(No title)",
    start: e.start?.dateTime ? new Date(e.start.dateTime + "Z").toISOString() : "",
    end: e.end?.dateTime ? new Date(e.end.dateTime + "Z").toISOString() : "",
    all_day: e.isAllDay || false,
    provider: "outlook",
    calendar_email: email,
    description: e.bodyPreview || null,
    attendee_emails: Array.isArray(e.attendees)
      ? e.attendees
          .map((attendee: any) => attendee?.emailAddress?.address?.toLowerCase?.().trim?.())
          .filter((attendeeEmail: string | undefined): attendeeEmail is string => Boolean(attendeeEmail))
      : [],
    organizer_email: e.organizer?.emailAddress?.address?.toLowerCase?.().trim?.() || null,
  }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsErr } = await anonClient.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims?.sub) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = claimsData.claims.sub as string;

    const { time_min, time_max } = await req.json();
    if (!time_min || !time_max) throw new Error("time_min and time_max required");

    const { data: connections } = await supabaseAdmin
      .from("calendar_connections")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true);

    if (!connections || connections.length === 0) {
      return new Response(JSON.stringify({ events: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const allEvents: CalendarEvent[] = [];

    for (const conn of connections) {
      let accessToken = conn.access_token;

      // Refresh token if expired
      if (conn.token_expires_at && new Date(conn.token_expires_at) < new Date()) {
        if (!conn.refresh_token) continue;
        let refreshed: any = null;
        if (conn.provider === "google") refreshed = await refreshGoogleToken(conn.refresh_token);
        else if (conn.provider === "outlook") refreshed = await refreshOutlookToken(conn.refresh_token);

        if (refreshed) {
          accessToken = refreshed.access_token;
          const updateData: any = {
            access_token: refreshed.access_token,
            token_expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
            updated_at: new Date().toISOString(),
          };
          if (refreshed.refresh_token) updateData.refresh_token = refreshed.refresh_token;
          await supabaseAdmin.from("calendar_connections").update(updateData).eq("id", conn.id);
        } else {
          console.error(`Failed to refresh ${conn.provider} token`);
          continue;
        }
      }

      if (!accessToken) continue;

      try {
        let events: CalendarEvent[] = [];
        if (conn.provider === "google") {
          events = await getGoogleEvents(accessToken, time_min, time_max, conn.account_email);
        } else if (conn.provider === "outlook") {
          events = await getOutlookEvents(accessToken, time_min, time_max, conn.account_email);
        }
        allEvents.push(...events);
      } catch (e) {
        console.error(`Error fetching events for ${conn.provider}:`, e);
      }
    }

    // Sort by start time
    allEvents.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

    return new Response(JSON.stringify({ events: allEvents }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
