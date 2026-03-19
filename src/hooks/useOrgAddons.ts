import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";

interface AddonStatuses {
  event_todos: boolean;
  event_seating: boolean;
  design_review: boolean;
  communication_hub: boolean;
  [key: string]: boolean;
}

const ALL_ENABLED: AddonStatuses = { event_todos: true, event_seating: true, design_review: true, communication_hub: true };

export const useOrgAddons = () => {
  const { role } = useAuth();
  const [addons, setAddons] = useState<AddonStatuses>({ event_todos: false, event_seating: false, design_review: false, communication_hub: false });
  const [loading, setLoading] = useState(true);
  const { orgId, loading: orgLoading } = useOrgId();

  useEffect(() => {
    // Super admins get all add-ons unlocked automatically
    if (role === "super_admin") {
      setAddons(ALL_ENABLED);
      setLoading(false);
      return;
    }

    if (orgLoading || !orgId) {
      if (!orgLoading) setLoading(false);
      return;
    }
    const check = async () => {
      try {
        const { data, error } = await (supabase.from("org_addons" as any) as any)
          .select("addon_key, is_active")
          .eq("org_id", orgId);
        if (error) {
          console.error("org_addons query error:", error);
        }
        const map: AddonStatuses = { event_todos: false, event_seating: false, design_review: false, communication_hub: false };
        (data || []).forEach((row: any) => {
          if (row.is_active) map[row.addon_key] = true;
        });
        setAddons(map);
      } catch (e) {
        console.error("org_addons check failed:", e);
      } finally {
        setLoading(false);
      }
    };
    check();
  }, [orgId, orgLoading, role]);

  return { addons, loading };
};
