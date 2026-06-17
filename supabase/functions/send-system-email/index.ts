// Public endpoint for triggering / previewing system emails from the UI.
// Two modes:
//   - mode: "test"     → render with sample tokens, send to provided "to"
//   - mode: "preview"  → render only, return { subject, html }
// Caller must be authenticated (admin of the target org).
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { renderSystemEmail, sendSystemEmail } from "../_shared/system-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function sampleTokens(): Record<string, string> {
  return {
    client_first_name: "Alex",
    client_full_name: "Alex Morgan",
    vendor_name: "Bloom Floral Co.",
    trip_name: "Sample Wedding",
    amount: "$1,250.00",
    due_date: "January 15, 2026",
    package_type: "Premium Coverage",
    form_name: "Client Intake Form",
    invite_role: "admin",
    message_preview: "Hi! Just checking in about the timeline...",
    action_link: "https://app.eventquo.com/my-trips",
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Validate user
    const userClient = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { mode, email_key, to, tokens } = body as {
      mode: "test" | "preview";
      email_key: string;
      to?: string;
      tokens?: Record<string, string>;
    };

    if (!email_key || !mode) {
      return new Response(JSON.stringify({ error: "email_key and mode are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const service = createClient(supabaseUrl, supabaseServiceKey);

    // Resolve caller's org (admin or super admin)
    const { data: roleRow } = await service
      .from("user_roles")
      .select("org_id, role")
      .eq("user_id", userData.user.id)
      .in("role", ["admin", "super_admin"])
      .maybeSingle();

    const orgId = roleRow?.org_id ?? null;

    const mergedTokens = { ...sampleTokens(), ...(tokens || {}) };

    if (mode === "preview") {
      const result = await renderSystemEmail({
        org_id: orgId,
        email_key,
        tokens: mergedTokens,
        supabase: service,
      });
      if (!result.ok) {
        return new Response(JSON.stringify({ error: result.reason }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({
        subject: result.subject,
        html: result.html,
        enabled: result.enabled,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // mode === "test"
    const recipient = to || userData.user.email;
    if (!recipient) {
      return new Response(JSON.stringify({ error: "no recipient" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const send = await sendSystemEmail({
      org_id: orgId,
      email_key,
      to: recipient,
      tokens: mergedTokens,
      supabase: service,
    });

    return new Response(JSON.stringify(send), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("send-system-email error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
