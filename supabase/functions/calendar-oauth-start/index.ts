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

    const body = await req.json();
    const provider = body?.provider;
    const requestedOrgId = typeof body?.org_id === "string" ? body.org_id : "";
    const requestedOrigin = typeof body?.return_origin === "string" ? body.return_origin : "";

    let roleQuery = supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin");
    if (requestedOrgId) roleQuery = roleQuery.eq("org_id", requestedOrgId);
    const { data: roles } = await roleQuery.limit(1);
    const role = roles?.[0];
    if (!role) throw new Error("Admin access required");

    if (!provider || !["google", "outlook"].includes(provider)) {
      throw new Error("Invalid provider. Must be 'google' or 'outlook'.");
    }

    const appUrl = /^https:\/\/(?:app\.eventquo\.com|[a-z0-9-]+\.lovable\.app)$/i.test(requestedOrigin)
      ? new URL(requestedOrigin).origin
      : "https://app.eventquo.com";
    const redirectUri = `${Deno.env.get("SUPABASE_URL")}/functions/v1/calendar-oauth-callback`;

    // Encode state with user info — HMAC-signed so it cannot be forged
    const state = await signState({
      user_id: user.id,
      org_id: role.org_id,
      provider,
      return_origin: appUrl,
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
