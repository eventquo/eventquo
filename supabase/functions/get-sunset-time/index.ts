import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { date, lat, lng, location, tripId } = await req.json();
    if (!date) throw new Error("date is required (YYYY-MM-DD)");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) throw new Error("Not authenticated");

    let latitude = typeof lat === "number" ? lat : null;
    let longitude = typeof lng === "number" ? lng : null;
    let resolvedLocation = location || "";

    // If only tripId is given, try to read venue lat/lng from trip
    if ((latitude === null || longitude === null) && tripId) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
      const sb = createClient(supabaseUrl, serviceKey);
      const { data: trip } = await sb.from("trips").select("destination, venue_lat, venue_lng").eq("id", tripId).maybeSingle();
      if (trip) {
        if (trip.venue_lat && trip.venue_lng) {
          latitude = Number(trip.venue_lat);
          longitude = Number(trip.venue_lng);
        }
        resolvedLocation = resolvedLocation || trip.destination || "";
      }
    }

    // Geocode using OpenStreetMap if still no coords and we have a place name
    if ((latitude === null || longitude === null) && resolvedLocation) {
      const geo = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(resolvedLocation)}`,
        { headers: { "User-Agent": "EventQuo/1.0 (contact@eventquo.com)" } }
      );
      if (geo.ok) {
        const arr = await geo.json();
        if (Array.isArray(arr) && arr[0]) {
          latitude = parseFloat(arr[0].lat);
          longitude = parseFloat(arr[0].lon);
        }
      }
    }

    if (latitude === null || longitude === null) {
      throw new Error("Could not resolve coordinates. Provide lat/lng or a recognizable location.");
    }

    // SunriseSunset.io API (free, no key)
    const url = `https://api.sunrisesunset.io/json?lat=${latitude}&lng=${longitude}&date=${encodeURIComponent(date)}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error("Sunset API unavailable");
    const j = await r.json();
    if (j.status !== "OK") throw new Error("Sunset lookup failed");

    return new Response(
      JSON.stringify({
        date,
        lat: latitude,
        lng: longitude,
        sunrise: j.results.sunrise,
        sunset: j.results.sunset,
        golden_hour: j.results.golden_hour,
        first_light: j.results.first_light,
        last_light: j.results.last_light,
        timezone: j.results.timezone,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
