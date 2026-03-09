import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

interface AddonStatuses {
  event_todos: boolean;
  [key: string]: boolean;
}

export const useOrgAddons = () => {
  const [addons, setAddons] = useState<AddonStatuses>({ event_todos: false });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const check = async () => {
      try {
        const { data } = await (supabase.from("org_addons" as any) as any)
          .select("addon_key, is_active");
        const map: AddonStatuses = { event_todos: false };
        (data || []).forEach((row: any) => {
          if (row.is_active) map[row.addon_key] = true;
        });
        setAddons(map);
      } catch {
        // silently fail - addon not available
      } finally {
        setLoading(false);
      }
    };
    check();
  }, []);

  return { addons, loading };
};
