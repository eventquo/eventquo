import { useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import SectionActivityFeed, { type ActivityItem } from "./SectionActivityFeed";

const STATUS_LABELS: Record<string, string> = {
  inquiry: "Inquiry",
  proposal: "Proposal",
  confirmed: "Confirmed",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const fetchEventActivity = async (orgId: string): Promise<ActivityItem[]> => {
  const { data } = await supabase
    .from("trips")
    .select("id, name, status, created_at, updated_at, destination")
    .eq("org_id", orgId)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (!data) return [];

  const items: ActivityItem[] = [];
  for (const e of data as any[]) {
    const created = new Date(e.created_at).getTime();
    const updated = new Date(e.updated_at).getTime();

    if (updated - created > 60000) {
      items.push({
        id: `${e.id}-updated`,
        type: "updated",
        title: e.name,
        subtitle: `Status: ${STATUS_LABELS[e.status] || e.status}`,
        timestamp: e.updated_at,
        linkTo: `/admin/events/${e.id}`,
      });
    }

    items.push({
      id: `${e.id}-created`,
      type: "created",
      title: e.name,
      subtitle: e.destination || undefined,
      timestamp: e.created_at,
      linkTo: `/admin/events/${e.id}`,
      badge: { label: STATUS_LABELS[e.status] || e.status },
    });
  }

  items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return items;
};

const EventsActivity = () => {
  const fetch = useCallback(fetchEventActivity, []);
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <SectionActivityFeed section="Events" fetchFn={fetch} />
    </div>
  );
};

export default EventsActivity;
