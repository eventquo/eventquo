// Shared helper: returns true if the org has paused all automated/system emails.
// Used by edge functions that send emails directly (not via system-email helper).
// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

export async function isOrgAutomatedEmailsPaused(
  org_id: string | null | undefined,
  client?: ReturnType<typeof createClient>,
): Promise<boolean> {
  if (!org_id) return false;
  const supabase = client || createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data } = await supabase
    .from("organizations")
    .select("automated_emails_paused")
    .eq("id", org_id)
    .maybeSingle();
  return !!(data as any)?.automated_emails_paused;
}
