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
    const { path, referrer, user_agent } = await req.json();
    if (!path) {
      return new Response(JSON.stringify({ error: "path required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get IP from headers
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-real-ip") ||
      "unknown";

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Check if IP is excluded
    const { data: excluded } = await supabase
      .from("excluded_ips")
      .select("id")
      .eq("ip_address", ip)
      .maybeSingle();

    if (excluded) {
      return new Response(JSON.stringify({ ok: true, excluded: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Geo lookup using ip-api.com (free, no key needed, 45 req/min)
    let country: string | null = null;
    let region: string | null = null;
    let city: string | null = null;

    if (ip && ip !== "unknown") {
      try {
        const geo = await fetch(`http://ip-api.com/json/${ip}?fields=country,regionName,city,status`, { signal: AbortSignal.timeout(3000) });
        const geoData = await geo.json();
        if (geoData.status === "success") {
          country = geoData.country || null;
          region = geoData.regionName || null;
          city = geoData.city || null;
        }
      } catch {
        // Geo lookup failed, continue without location
      }
    }

    await supabase.from("page_views").insert({
      path,
      referrer: referrer || null,
      user_agent: user_agent || null,
      ip_address: ip,
      country,
      region,
      city,
    });

    return new Response(
      JSON.stringify({ ok: true, ip }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
