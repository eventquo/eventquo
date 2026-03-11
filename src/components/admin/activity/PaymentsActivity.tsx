import { useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import SectionActivityFeed, { type ActivityItem } from "./SectionActivityFeed";

const fetchPaymentActivity = async (orgId: string): Promise<ActivityItem[]> => {
  const { data } = await (supabase.from("payments") as any)
    .select("id, amount, currency, status, package_type, created_at, updated_at, clients(first_name, last_name), trips(name)")
    .eq("org_id", orgId)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (!data) return [];

  const items: ActivityItem[] = [];
  for (const p of data as any[]) {
    const clientName = p.clients ? `${p.clients.first_name} ${p.clients.last_name || ""}`.trim() : "Unknown";
    const created = new Date(p.created_at).getTime();
    const updated = new Date(p.updated_at).getTime();

    if (updated - created > 60000) {
      items.push({
        id: `${p.id}-updated`,
        type: "status_changed",
        title: `$${p.amount} — ${clientName}`,
        subtitle: `Status: ${p.status}`,
        timestamp: p.updated_at,
        linkTo: `/admin/payments`,
      });
    }

    items.push({
      id: `${p.id}-created`,
      type: "created",
      title: `$${p.amount} — ${clientName}`,
      subtitle: p.trips?.name || p.package_type || undefined,
      timestamp: p.created_at,
      linkTo: `/admin/payments`,
      badge: { label: p.status.charAt(0).toUpperCase() + p.status.slice(1) },
    });
  }

  items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return items;
};

const PaymentsActivity = () => {
  const fetch = useCallback(fetchPaymentActivity, []);
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <SectionActivityFeed section="Payments" fetchFn={fetch} />
    </div>
  );
};

export default PaymentsActivity;
