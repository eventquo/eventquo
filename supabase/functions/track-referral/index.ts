import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { referral_code, user_agent } = await req.json();
    if (!referral_code) {
      return new Response(JSON.stringify({ error: "Missing referral_code" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    // Find referrer by code
    const { data: referrer } = await supabase
      .from("referrers")
      .select("id")
      .eq("referral_code", referral_code)
      .eq("status", "active")
      .limit(1);

    if (!referrer?.[0]) {
      return new Response(JSON.stringify({ error: "Invalid referral code" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get IP and country via ip-api.com
    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    let country = "Unknown";
    try {
      const geoResp = await fetch(`http://ip-api.com/json/${clientIp}?fields=country`);
      if (geoResp.ok) {
        const geoData = await geoResp.json();
        country = geoData.country || "Unknown";
      }
    } catch {}

    // Log click
    await supabase.from("referral_link_clicks").insert({
      referrer_id: referrer[0].id,
      referral_code,
      ip_address: clientIp,
      country,
      user_agent: user_agent || null,
    });

    return new Response(JSON.stringify({ success: true, referrer_id: referrer[0].id, country }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
