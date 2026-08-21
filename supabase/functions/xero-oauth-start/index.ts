import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { signState } from "../_shared/signed-state.ts";
import { corsHeaders, json, redirectUri, XERO_AUTH_URL, XERO_SCOPES, xeroCredentials } from "../_shared/xero.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing auth");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    const { data: role } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle();
    if (!role?.org_id) throw new Error("Admin access required");

    const { clientId } = xeroCredentials();
    const appUrl = Deno.env.get("APP_URL") || "https://app.eventquo.com";

    const state = await signState({
      user_id: user.id,
      org_id: role.org_id,
      email: user.email,
      return_url: `${appUrl}/admin/settings?section=connections&integration=xero`,
    });

    const params = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri(),
      scope: XERO_SCOPES,
      state,
    });

    return json({ url: `${XERO_AUTH_URL}?${params}` });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return json({ error: message }, 400);
  }
});
