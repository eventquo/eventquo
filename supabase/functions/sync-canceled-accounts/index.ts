import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { adminClient, markOrgCanceled, CANCELED_PLAN } from "../_shared/crm-lifecycle.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const EVENTQUO_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";
// Plans that are granted manually and must never be auto-canceled
const PROTECTED_PLANS = ["beta_tester", "complimentary"];

const log = (step: string, details?: unknown) => {
  const d = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[SYNC-CANCELED] ${step}${d}`);
};

const ACTIVE_STATUSES = ["active", "trialing", "past_due", "unpaid"];

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = adminClient();
    const body = await req.json().catch(() => ({} as any));
    const targetOrgId: string | undefined = body?.org_id;
    const force: boolean = body?.force === true;

    // When called from Super Admin, require a super admin token
    const authHeader = req.headers.get("Authorization");
    if (targetOrgId) {
      if (!authHeader?.startsWith("Bearer ")) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 401,
        });
      }
      const { data: userData } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
      const user = userData?.user;
      if (!user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 401,
        });
      }
      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);
      if (!(roles ?? []).some((r: any) => r.role === "super_admin")) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 403,
        });
      }
    }

    let query = supabase
      .from("organizations")
      .select("id, name, plan, is_active, owner_id, trial_ends_at, stripe_customer_id");
    if (targetOrgId) query = query.eq("id", targetOrgId);
    const { data: orgs, error } = await query;
    if (error) throw new Error(error.message);

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    const stripe = stripeKey ? new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" }) : null;

    const now = Date.now();
    const canceled: string[] = [];
    const skipped: string[] = [];

    for (const org of orgs ?? []) {
      if (org.id === EVENTQUO_ORG_ID) continue;
      if (org.plan === CANCELED_PLAN) continue;
      if (!force && PROTECTED_PLANS.includes(org.plan)) {
        skipped.push(org.id);
        continue;
      }

      // Owner email for both Stripe lookup and CRM matching
      const { data: profile } = await supabase
        .from("profiles")
        .select("email")
        .eq("id", org.owner_id)
        .maybeSingle();
      const email = profile?.email ?? null;

      let hasLiveSub = false;
      if (stripe) {
        try {
          let customerId = org.stripe_customer_id as string | null;
          if (!customerId && email) {
            const customers = await stripe.customers.list({ email, limit: 1 });
            customerId = customers.data[0]?.id ?? null;
          }
          if (customerId) {
            const subs = await stripe.subscriptions.list({
              customer: customerId,
              status: "all",
              limit: 100,
            });
            hasLiveSub = subs.data.some((s: any) => ACTIVE_STATUSES.includes(s.status));
          }
        } catch (e) {
          log("Stripe lookup failed, leaving org untouched", {
            orgId: org.id,
            message: (e as Error).message,
          });
          skipped.push(org.id);
          continue;
        }
      }

      if (hasLiveSub && !force) continue;

      const trialOver = org.trial_ends_at ? new Date(org.trial_ends_at).getTime() < now : false;
      const isTrial = org.plan === "trial";

      // Trials only cancel once the trial date has passed; paid plans cancel as
      // soon as Stripe no longer reports a live subscription (i.e. period ended).
      const shouldCancel = force || (isTrial ? trialOver : true);
      if (!shouldCancel) continue;

      const done = await markOrgCanceled(
        supabase,
        { id: org.id, plan: org.plan, owner_id: org.owner_id, is_active: org.is_active },
        { email, reason: force ? "Set by Super Admin" : isTrial ? "Trial ended without payment" : "Subscription ended" }
      );
      if (done) canceled.push(org.id);
    }

    log("Sweep complete", { checked: orgs?.length ?? 0, canceled: canceled.length });

    return new Response(JSON.stringify({ success: true, checked: orgs?.length ?? 0, canceled, skipped }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (e: any) {
    log("ERROR", { message: e.message });
    return new Response(JSON.stringify({ error: e.message ?? "Unknown error" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
