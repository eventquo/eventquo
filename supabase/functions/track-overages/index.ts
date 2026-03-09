import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Plan limits by tier
const PLAN_LIMITS: Record<string, { contacts: number; events: number; users: number }> = {
  package_one: { contacts: 50, events: 5, users: 1 },
  package_two: { contacts: 500, events: 25, users: 2 },
  package_three: { contacts: 5000, events: 100, users: 5 },
};

// Rate in cents
const RATES: Record<string, number> = {
  contact: 10,
  event: 10,
  user: 1000,
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[TRACK-OVERAGE] ${step}${detailsStr}`);
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    // Get all active organizations with their plans
    const { data: orgs, error: orgError } = await supabase
      .from("organizations")
      .select("id, plan, owner_id")
      .eq("is_active", true);

    if (orgError) throw orgError;
    logStep("Found organizations", { count: orgs?.length });

    const billingMonth = new Date().toISOString().slice(0, 7); // e.g., '2026-03'

    for (const org of orgs || []) {
      const limits = PLAN_LIMITS[org.plan];
      if (!limits) {
        logStep("Skipping org with unknown plan", { orgId: org.id, plan: org.plan });
        continue;
      }

      // Count current contacts (clients + vendors)
      const [clientsRes, tripsRes] = await Promise.all([
        supabase.from("clients").select("id", { count: "exact", head: true }).eq("org_id", org.id),
        supabase.from("trips").select("id", { count: "exact", head: true }).eq("org_id", org.id),
      ]);

      const contactCount = clientsRes.count || 0;
      const eventCount = tripsRes.count || 0;

      // Update high-water marks for contacts
      if (contactCount > limits.contacts) {
        await supabase.from("overage_tracking").upsert(
          {
            org_id: org.id,
            resource_type: "contact",
            billing_month: billingMonth,
            high_water_mark: contactCount,
            plan_limit: limits.contacts,
            rate_cents: RATES.contact,
          },
          { onConflict: "org_id,resource_type,billing_month" }
        ).then(({ error }) => {
          // Only update if new count is higher than existing high_water_mark
          if (error) logStep("Error upserting contact overage", { orgId: org.id, error: error.message });
        });

        // Re-check to only keep the max
        const { data: existing } = await supabase
          .from("overage_tracking")
          .select("high_water_mark")
          .eq("org_id", org.id)
          .eq("resource_type", "contact")
          .eq("billing_month", billingMonth)
          .single();

        if (existing && contactCount > existing.high_water_mark) {
          await supabase
            .from("overage_tracking")
            .update({ high_water_mark: contactCount, updated_at: new Date().toISOString() })
            .eq("org_id", org.id)
            .eq("resource_type", "contact")
            .eq("billing_month", billingMonth);
        }
      }

      // Update high-water marks for events
      if (eventCount > limits.events) {
        await supabase.from("overage_tracking").upsert(
          {
            org_id: org.id,
            resource_type: "event",
            billing_month: billingMonth,
            high_water_mark: eventCount,
            plan_limit: limits.events,
            rate_cents: RATES.event,
          },
          { onConflict: "org_id,resource_type,billing_month" }
        );

        const { data: existing } = await supabase
          .from("overage_tracking")
          .select("high_water_mark")
          .eq("org_id", org.id)
          .eq("resource_type", "event")
          .eq("billing_month", billingMonth)
          .single();

        if (existing && eventCount > existing.high_water_mark) {
          await supabase
            .from("overage_tracking")
            .update({ high_water_mark: eventCount, updated_at: new Date().toISOString() })
            .eq("org_id", org.id)
            .eq("resource_type", "event")
            .eq("billing_month", billingMonth);
        }
      }

      logStep("Processed org", { orgId: org.id, contacts: contactCount, events: eventCount });
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: msg });
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
