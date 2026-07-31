import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";

export interface PartnerMembership {
  partner_id: string;
  name: string;
  slug: string;
  badge_label: string;
  badge_color: string;
  logo_url: string | null;
  info_title: string | null;
  info_description: string | null;
  discount_percent: number;
  discount_unit: string;
  discount_count: number;
  member_status: string;
}

/**
 * Returns the active partner membership (e.g. ABC) matched on the signed-in
 * user's email, and links the org to that partner automatically.
 */
export const usePartnerMembership = () => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [membership, setMembership] = useState<PartnerMembership | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user?.email) {
        setMembership(null);
        setLoading(false);
        return;
      }
      const { data } = await (supabase.rpc as any)("get_partner_membership", {
        _email: user.email,
      });
      if (cancelled) return;
      const row = Array.isArray(data) ? data[0] : null;
      setMembership((row as PartnerMembership) ?? null);
      setLoading(false);
      if (row && orgId) {
        await (supabase.rpc as any)("sync_partner_membership_link", { _org_id: orgId });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.email, orgId]);

  return { membership, loading };
};
