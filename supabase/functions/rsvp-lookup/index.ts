import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const eventId = typeof body?.eventId === "string" ? body.eventId.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!uuidPattern.test(eventId) || email.length > 320 || !emailPattern.test(email)) {
      return json({ error: "A valid event and email are required" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const { data, error } = await supabase.rpc("rsvp_lookup", {
      _event_id: eventId,
      _email: email,
    });

    if (error) {
      console.error("RSVP lookup failed:", error.message);
      return json({ error: "Unable to look up this invitation" }, 500);
    }

    return json({ guest: Array.isArray(data) ? data[0] ?? null : null });
  } catch (error) {
    console.error("RSVP lookup request failed:", error instanceof Error ? error.message : "Unknown error");
    return json({ error: "Invalid request" }, 400);
  }
});
