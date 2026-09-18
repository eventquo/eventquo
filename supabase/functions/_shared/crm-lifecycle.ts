// Shared helpers to keep account lifecycle (canceled / reactivated) in sync with
// the EventQuo CRM contact for the account owner.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.57.2";

export const EVENTQUO_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";

export const CANCELED_PLAN = "canceled";

const log = (step: string, details?: unknown) => {
  const d = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[CRM-LIFECYCLE] ${step}${d}`);
};

export function adminClient(): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );
}

/** Set the EventQuo CRM contact for this email to a given contact type. */
export async function setCrmContactType(
  supabase: SupabaseClient,
  email: string | null | undefined,
  clientType: string
) {
  if (!email) return;
  try {
    const { data, error } = await supabase
      .from("clients")
      .update({ client_type: clientType })
      .eq("org_id", EVENTQUO_ORG_ID)
      .ilike("email", email)
      .select("id");
    if (error) {
      log("CRM update failed", { email, clientType, message: error.message });
      return;
    }
    log("CRM contact updated", { email, clientType, count: data?.length ?? 0 });
  } catch (e) {
    log("CRM update threw", { message: (e as Error).message });
  }
}

async function ownerEmail(supabase: SupabaseClient, ownerId: string | null): Promise<string | null> {
  if (!ownerId) return null;
  const { data } = await supabase.from("profiles").select("email").eq("id", ownerId).maybeSingle();
  return data?.email ?? null;
}

/**
 * Mark an org as canceled: plan = 'canceled', is_active = false, stamp canceled_at,
 * remember the previous plan, and flip the EventQuo CRM contact to "Lost".
 * No-op when the org is already canceled.
 */
export async function markOrgCanceled(
  supabase: SupabaseClient,
  org: { id: string; plan: string; owner_id?: string | null; is_active?: boolean },
  opts: { reason?: string | null; email?: string | null } = {}
) {
  if (org.plan === CANCELED_PLAN) return false;

  const { error } = await supabase
    .from("organizations")
    .update({
      plan: CANCELED_PLAN,
      is_active: false,
      canceled_at: new Date().toISOString(),
      previous_plan: org.plan,
      cancellation_reason: opts.reason ?? null,
      mrr_cents: 0,
    })
    .eq("id", org.id);

  if (error) {
    log("Failed to mark org canceled", { orgId: org.id, message: error.message });
    return false;
  }
  log("Org marked canceled", { orgId: org.id, previousPlan: org.plan });

  const email = opts.email ?? (await ownerEmail(supabase, org.owner_id ?? null));
  await setCrmContactType(supabase, email, "lost");
  return true;
}

/**
 * Reverse a cancellation when the account pays again.
 * Clears the canceled state and moves the CRM contact off "Lost".
 */
export async function markOrgReactivated(
  supabase: SupabaseClient,
  org: { id: string; plan: string; owner_id?: string | null },
  newPlan: string,
  opts: { email?: string | null } = {}
) {
  if (org.plan !== CANCELED_PLAN) return false;

  const { error } = await supabase
    .from("organizations")
    .update({
      plan: newPlan,
      is_active: true,
      canceled_at: null,
      cancellation_reason: null,
    })
    .eq("id", org.id);

  if (error) {
    log("Failed to reactivate org", { orgId: org.id, message: error.message });
    return false;
  }
  log("Org reactivated", { orgId: org.id, newPlan });

  const email = opts.email ?? (await ownerEmail(supabase, org.owner_id ?? null));
  await setCrmContactType(supabase, email, "current");
  return true;
}
