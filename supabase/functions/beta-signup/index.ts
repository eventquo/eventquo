import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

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
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { full_name, email, company_name } = await req.json();

    if (!full_name || !email) {
      return new Response(
        JSON.stringify({ error: "Name and email are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check capacity
    const { data: settings } = await supabase
      .from("beta_settings")
      .select("max_testers")
      .limit(1)
      .single();

    const maxTesters = settings?.max_testers ?? 25;

    const { count } = await supabase
      .from("beta_testers")
      .select("id", { count: "exact", head: true })
      .eq("status", "active");

    if ((count ?? 0) >= maxTesters) {
      return new Response(
        JSON.stringify({ error: "Beta program is full. All spots have been claimed." }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check if email already registered
    const { data: existing } = await supabase
      .from("beta_testers")
      .select("id")
      .eq("email", email.toLowerCase().trim())
      .maybeSingle();

    if (existing) {
      return new Response(
        JSON.stringify({ error: "This email is already registered for the beta." }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get beta duration
    const betaDurationMonths = settings?.beta_duration_months ?? 6;
    const betaEndsAt = new Date();
    betaEndsAt.setMonth(betaEndsAt.getMonth() + betaDurationMonths);

    // Insert beta tester
    const { error: insertError } = await supabase
      .from("beta_testers")
      .insert({
        email: email.toLowerCase().trim(),
        full_name,
        company_name: company_name || null,
        status: "active",
        beta_ends_at: betaEndsAt.toISOString(),
      });

    if (insertError) {
      console.error("[beta-signup] insert failed:", insertError.message);
      return new Response(
        JSON.stringify({ error: "Failed to register beta tester. Please try again." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
