import { useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import SectionActivityFeed, { type ActivityItem } from "./SectionActivityFeed";

const fetchVendorActivity = async (orgId: string): Promise<ActivityItem[]> => {
  const { data } = await supabase
    .from("vendors")
    .select("id, name, vendor_type, category, created_at, updated_at")
    .eq("org_id", orgId)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (!data) return [];

  const items: ActivityItem[] = [];
  for (const v of data as any[]) {
    const created = new Date(v.created_at).getTime();
    const updated = new Date(v.updated_at).getTime();

    if (updated - created > 60000) {
      items.push({
        id: `${v.id}-updated`,
        type: "updated",
        title: v.name,
        subtitle: v.category || v.vendor_type,
        timestamp: v.updated_at,
        linkTo: `/admin/companies/${v.id}`,
      });
    }

    items.push({
      id: `${v.id}-created`,
      type: "created",
      title: v.name,
      subtitle: v.category || undefined,
      timestamp: v.created_at,
      linkTo: `/admin/companies/${v.id}`,
      badge: { label: v.vendor_type === "preferred" ? "Preferred" : "Regular" },
    });
  }

  items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return items;
};

const VendorsActivity = () => {
  const fetch = useCallback(fetchVendorActivity, []);
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <SectionActivityFeed section="Companies" fetchFn={fetch} />
    </div>
  );
};

export default VendorsActivity;
