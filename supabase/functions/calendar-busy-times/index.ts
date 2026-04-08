import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function refreshGoogleToken(refreshToken: string): Promise<{ access_token: string; expires_in: number } | null> {
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID")!;
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET")!;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) return null;
  return await res.json();
}

async function refreshOutlookToken(refreshToken: string): Promise<{ access_token: string; refresh_token?: string; expires_in: number } | null> {
  const clientId = Deno.env.get("MICROSOFT_CLIENT_ID")!;
  const clientSecret = Deno.env.get("MICROSOFT_CLIENT_SECRET")!;

  const res = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: "offline_access Calendars.Read",
    }),
  });

  if (!res.ok) return null;
  return await res.json();
}

async function getGoogleBusyTimes(accessToken: string, timeMin: string, timeMax: string): Promise<{ start: string; end: string }[]> {
  const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      timeMin,
      timeMax,
      items: [{ id: "primary" }],
    }),
  });

  if (!res.ok) {
    console.error("Google FreeBusy error:", await res.text());
    return [];
  }

  const data = await res.json();
  return (data.calendars?.primary?.busy || []).map((b: any) => ({
    start: b.start,
    end: b.end,
  }));
}

async function getOutlookBusyTimes(accessToken: string, timeMin: string, timeMax: string): Promise<{ start: string; end: string }[]> {
  const res = await fetch("https://graph.microsoft.com/v1.0/me/calendarview?" + new URLSearchParams({
    startDateTime: timeMin,
    endDateTime: timeMax,
    $select: "start,end,showAs",
    $top: "200",
  }), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    console.error("Outlook CalendarView error:", await res.text());
    return [];
  }

  const data = await res.json();
  return (data.value || [])
    .filter((e: any) => e.showAs !== "free")
    .map((e: any) => ({
      start: e.start?.dateTime ? new Date(e.start.dateTime + "Z").toISOString() : e.start,
      end: e.end?.dateTime ? new Date(e.end.dateTime + "Z").toISOString() : e.end,
    }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { user_id, time_min, time_max } = await req.json();
    if (!user_id || !time_min || !time_max) {
      throw new Error("user_id, time_min, and time_max are required");
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Get all active calendar connections for this user
    const { data: connections } = await supabase
      .from("calendar_connections")
      .select("*")
      .eq("user_id", user_id)
      .eq("is_active", true);

    if (!connections || connections.length === 0) {
      return new Response(JSON.stringify({ busy: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const allBusy: { start: string; end: string }[] = [];

    for (const conn of connections) {
      let accessToken = conn.access_token;

      // Check if token is expired and refresh
      if (conn.token_expires_at && new Date(conn.token_expires_at) < new Date()) {
        if (conn.refresh_token) {
          let refreshed: any = null;
          if (conn.provider === "google") {
            refreshed = await refreshGoogleToken(conn.refresh_token);
          } else if (conn.provider === "outlook") {
            refreshed = await refreshOutlookToken(conn.refresh_token);
          }

          if (refreshed) {
            accessToken = refreshed.access_token;
            const updateData: any = {
              access_token: refreshed.access_token,
              token_expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
              updated_at: new Date().toISOString(),
            };
            if (refreshed.refresh_token) updateData.refresh_token = refreshed.refresh_token;
            await supabase.from("calendar_connections").update(updateData).eq("id", conn.id);
          } else {
            console.error(`Failed to refresh ${conn.provider} token for connection ${conn.id}`);
            continue;
          }
        } else {
          continue;
        }
      }

      if (!accessToken) continue;

      try {
        let busy: { start: string; end: string }[] = [];
        if (conn.provider === "google") {
          busy = await getGoogleBusyTimes(accessToken, time_min, time_max);
        } else if (conn.provider === "outlook") {
          busy = await getOutlookBusyTimes(accessToken, time_min, time_max);
        }
        allBusy.push(...busy);
      } catch (e) {
        console.error(`Error fetching busy times for ${conn.provider}:`, e);
      }
    }

    return new Response(JSON.stringify({ busy: allBusy }), {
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
