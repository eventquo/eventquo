import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function getOrgStripeKey(supabaseAdmin: any, orgId: string): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from("org_stripe_keys")
    .select("stripe_secret_key")
    .eq("org_id", orgId)
    .single();
  if (error || !data?.stripe_secret_key) {
    throw new Error("No Stripe API key configured. Please add your Stripe key in Settings.");
  }
  return data.stripe_secret_key;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } }
    );

    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsErr } = await anonClient.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 401,
      });
    }
    const userId = claimsData.claims.sub;

    const { client_id, return_url } = await req.json();
    if (!client_id) throw new Error("client_id is required");

    const { data: client, error: clientErr } = await supabaseAdmin
      .from("clients")
      .select("id, email, first_name, last_name, stripe_customer_id, org_id, user_id")
      .eq("id", client_id)
      .single();

    if (clientErr || !client) throw new Error("Client not found");
    if (!client.org_id) throw new Error("Client has no organization");

    // Authorization: caller must be admin in same org or the client themselves
    const isClientSelf = client.user_id === userId;
    if (!isClientSelf) {
      const { data: role } = await supabaseAdmin
        .from("user_roles")
        .select("role, org_id")
        .eq("user_id", userId)
        .in("role", ["admin", "super_admin"])
        .limit(1);

      const isAuthorized = role?.some(
        (r: any) => r.role === "super_admin" || (r.role === "admin" && r.org_id === client.org_id)
      );
      if (!isAuthorized) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 403,
        });
      }
    }

    const stripeKey = await getOrgStripeKey(supabaseAdmin, client.org_id);
    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    let customerId = client.stripe_customer_id;

    if (!customerId) {
      if (client.email) {
        const existing = await stripe.customers.list({ email: client.email, limit: 1 });
        if (existing.data.length > 0) {
          customerId = existing.data[0].id;
        }
      }
      if (!customerId) {
        const customer = await stripe.customers.create({
          name: `${client.first_name} ${client.last_name}`,
          email: client.email || undefined,
        });
        customerId = customer.id;
      }
      await supabaseAdmin
        .from("clients")
        .update({ stripe_customer_id: customerId })
        .eq("id", client_id);
    }

    const origin = req.headers.get("origin") || "https://itineraryassistant.lovable.app";
    const successUrl = return_url ? `${return_url}${return_url.includes('?') ? '&' : '?'}card_saved=true` : `${origin}/admin/clients/${client_id}?card_saved=true`;
    const cancelUrl = return_url || `${origin}/admin/clients/${client_id}`;

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "setup",
      payment_method_types: ["card"],
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
