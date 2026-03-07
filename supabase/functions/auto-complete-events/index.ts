import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, serviceKey);

    const today = new Date().toISOString().split("T")[0];

    // Find booked events where the end_date (or start_date if no end_date) has passed
    const { data: events, error: fetchError } = await supabase
      .from("trips")
      .select("id, name, start_date, end_date")
      .eq("status", "booked")
      .lt("end_date", today);

    if (fetchError) {
      console.error("Error fetching events:", fetchError.message);
      throw fetchError;
    }

    // Also get events with no end_date but start_date has passed
    const { data: eventsNoEnd, error: fetchError2 } = await supabase
      .from("trips")
      .select("id, name, start_date, end_date")
      .eq("status", "booked")
      .is("end_date", null)
      .not("start_date", "is", null)
      .lt("start_date", today);

    if (fetchError2) {
      console.error("Error fetching events (no end):", fetchError2.message);
      throw fetchError2;
    }

    const allEvents = [...(events || []), ...(eventsNoEnd || [])];

    if (allEvents.length === 0) {
      return new Response(JSON.stringify({ message: "No events to complete", count: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const ids = allEvents.map((e) => e.id);

    const { error: updateError } = await supabase
      .from("trips")
      .update({ status: "complete" })
      .in("id", ids);

    if (updateError) {
      console.error("Error updating events:", updateError.message);
      throw updateError;
    }

    console.log(`Auto-completed ${ids.length} event(s):`, allEvents.map((e) => e.name));

    return new Response(
      JSON.stringify({ message: `Completed ${ids.length} event(s)`, count: ids.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
