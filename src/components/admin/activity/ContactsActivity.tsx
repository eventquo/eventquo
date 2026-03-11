import { useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import SectionActivityFeed, { type ActivityItem } from "./SectionActivityFeed";

const TYPE_LABELS: Record<string, string> = {
  lead: "Lead",
  booked: "Booked",
  current: "Current",
  past: "Past",
};

const fetchContactActivity = async (orgId: string): Promise<ActivityItem[]> => {
  const { data } = await supabase
    .from("clients")
    .select("id, first_name, last_name, client_type, created_at, updated_at, email")
    .eq("org_id", orgId)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (!data) return [];

  const items: ActivityItem[] = [];
  for (const c of data) {
    const name = `${c.first_name} ${c.last_name || ""}`.trim();

    // If updated_at differs from created_at by more than 1 minute, show an update event
    const created = new Date(c.created_at).getTime();
    const updated = new Date(c.updated_at).getTime();

    if (updated - created > 60000) {
      items.push({
        id: `${c.id}-updated`,
        type: "updated",
        title: name,
        subtitle: `Type: ${TYPE_LABELS[c.client_type] || c.client_type}`,
        timestamp: c.updated_at,
        linkTo: `/admin/clients/${c.id}`,
      });
    }

    items.push({
      id: `${c.id}-created`,
      type: "created",
      title: name,
      subtitle: c.email || undefined,
      timestamp: c.created_at,
      linkTo: `/admin/clients/${c.id}`,
      badge: { label: TYPE_LABELS[c.client_type] || c.client_type },
    });
  }

  items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return items;
};

const ContactsActivity = () => {
  const fetch = useCallback(fetchContactActivity, []);
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <SectionActivityFeed section="Contacts" fetchFn={fetch} />
    </div>
  );
};

export default ContactsActivity;
