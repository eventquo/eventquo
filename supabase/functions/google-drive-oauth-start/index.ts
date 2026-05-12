import { createClient } from "npm:@supabase/supabase-js@2.49.1";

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

    // Verify admin role (handle users with admin in multiple orgs).
    // Use the org_id passed by the client when provided (e.g. when a super
    // admin is setting up an account), otherwise use the first admin org.
    let bodyOrgId: string | null = null;
    try {
      const body = await req.json().catch(() => ({}));
      bodyOrgId = body?.org_id ?? null;
    } catch (_) {
      bodyOrgId = null;
    }

    const { data: roles } = await supabase
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin"]);

    if (!roles || roles.length === 0) throw new Error("Admin access required");

    let chosenOrgId: string | null = null;
    if (bodyOrgId) {
      const match = roles.find((r: any) => r.org_id === bodyOrgId);
      const isSuper = roles.some((r: any) => r.role === "super_admin");
      if (match || isSuper) chosenOrgId = bodyOrgId;
    }
    if (!chosenOrgId) {
      const adminRow = roles.find((r: any) => r.role === "admin" && r.org_id);
      chosenOrgId = adminRow?.org_id ?? null;
    }

    if (!chosenOrgId) throw new Error("No organization found for this user");

    const role = { org_id: chosenOrgId };

    const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
    if (!clientId) throw new Error("Google Client ID not configured");

    const redirectUri = `${Deno.env.get("SUPABASE_URL")}/functions/v1/google-drive-oauth-callback`;

    const scopes = [
      "https://www.googleapis.com/auth/drive",
      "https://www.googleapis.com/auth/userinfo.email",
    ];

    // Store org_id in state param for callback
    const state = btoa(JSON.stringify({ org_id: role.org_id, user_id: user.id }));

    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", scopes.join(" "));
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
    authUrl.searchParams.set("state", state);

    return new Response(JSON.stringify({ url: authUrl.toString() }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
