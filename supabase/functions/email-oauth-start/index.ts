import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { signState } from "../_shared/signed-state.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;

    const { provider, return_origin } = await req.json();
    if (!provider || !["google", "microsoft", "icloud", "imap"].includes(provider)) {
      return new Response(JSON.stringify({ error: "Invalid provider" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const NYLAS_CLIENT_ID = Deno.env.get("NYLAS_CLIENT_ID");
    if (!NYLAS_CLIENT_ID) {
      return new Response(JSON.stringify({ error: "Nylas client ID not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const CALLBACK_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1/email-oauth-callback`;
    const requestedOrigin = typeof return_origin === "string" ? return_origin : "";
    const allowedOrigin = /^https:\/\/(?:app\.eventquo\.com|[a-z0-9-]+\.lovable\.app)$/i.test(requestedOrigin)
      ? new URL(requestedOrigin).origin
      : "https://app.eventquo.com";

    // Map our provider names to Nylas provider values
    const nylasProvider = provider === "microsoft" ? "microsoft" : provider === "google" ? "google" : provider === "icloud" ? "icloud" : undefined;

    const params: Record<string, string> = {
      client_id: NYLAS_CLIENT_ID,
      redirect_uri: CALLBACK_URL,
      response_type: "code",
      state: await signState({ user_id: userId, provider, return_origin: allowedOrigin }),
    };

    // Note: Nylas v3 manages Google refresh tokens internally — no extra OAuth params needed

    // Only add provider param for Google/Microsoft; IMAP uses default
    if (nylasProvider) {
      params.provider = nylasProvider;
    }

    const authUrl = `https://api.us.nylas.com/v3/connect/auth?${new URLSearchParams(params).toString()}`;

    return new Response(JSON.stringify({ auth_url: authUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("email-oauth-start error:", err);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
