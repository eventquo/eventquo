import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { signState } from "../_shared/signed-state.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing auth");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    const { data: role } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();
    if (!role) throw new Error("Admin access required");

    const { provider } = await req.json();
    if (!provider || !["google", "outlook"].includes(provider)) {
      throw new Error("Invalid provider. Must be 'google' or 'outlook'.");
    }

    const appUrl = Deno.env.get("APP_URL") || "https://eventquo.lovable.app";
    const redirectUri = `${Deno.env.get("SUPABASE_URL")}/functions/v1/calendar-oauth-callback`;

    // Encode state with user info — HMAC-signed so it cannot be forged
    const state = await signState({
      user_id: user.id,
      org_id: role.org_id,
      provider,
      return_url: `${appUrl}/admin/settings?section=connections`,
    });

    let authUrl: string;

    if (provider === "google") {
      const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
      if (!clientId) throw new Error("Google Client ID not configured");

      const scopes = [
        "https://www.googleapis.com/auth/calendar.readonly",
        "https://www.googleapis.com/auth/calendar.freebusy",
      ];

      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: scopes.join(" "),
        access_type: "offline",
        prompt: "consent",
        state,
      });
      authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
    } else {
      // Outlook / Microsoft
      const clientId = Deno.env.get("MICROSOFT_CLIENT_ID");
      if (!clientId) throw new Error("Microsoft Client ID not configured. Add MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET secrets.");

      const scopes = [
        "offline_access",
        "Calendars.Read",
      ];

      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: scopes.join(" "),
        state,
      });
      authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params}`;
    }

    return new Response(JSON.stringify({ url: authUrl }), {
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
