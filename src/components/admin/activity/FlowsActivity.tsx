import { useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import SectionActivityFeed, { type ActivityItem } from "./SectionActivityFeed";

const fetchFlowActivity = async (orgId: string): Promise<ActivityItem[]> => {
  // Get flows for this org
  const { data: flows } = await supabase
    .from("flows")
    .select("id, name, status, created_at, updated_at")
    .eq("org_id", orgId)
    .order("updated_at", { ascending: false })
    .limit(50);

  if (!flows || flows.length === 0) return [];

  const flowMap = new Map(flows.map(f => [f.id, f]));

  // Get recent enrollments for these flows
  const { data: enrollments } = await supabase
    .from("flow_enrollments")
    .select("id, status, flow_id, entity_type, created_at, updated_at")
    .in("flow_id", flows.map(f => f.id))
    .order("created_at", { ascending: false })
    .limit(100);

  const items: ActivityItem[] = [];

  // Flow create/update events
  for (const f of flows) {
    const created = new Date(f.created_at).getTime();
    const updated = new Date(f.updated_at).getTime();

    if (updated - created > 60000) {
      items.push({
        id: `flow-${f.id}-updated`,
        type: "updated",
        title: f.name,
        subtitle: `Status: ${f.status}`,
        timestamp: f.updated_at,
        linkTo: `/admin/flows/${f.id}`,
      });
    }

    items.push({
      id: `flow-${f.id}-created`,
      type: "created",
      title: f.name,
      subtitle: "Flow created",
      timestamp: f.created_at,
      linkTo: `/admin/flows/${f.id}`,
      badge: { label: f.status === "live" ? "Live" : "Draft" },
    });
  }

  // Enrollment events
  for (const e of (enrollments || [])) {
    const flow = flowMap.get(e.flow_id);
    items.push({
      id: `enroll-${e.id}`,
      type: "created",
      title: `New enrollment in ${flow?.name || "Flow"}`,
      subtitle: `${e.entity_type} — ${e.status}`,
      timestamp: e.created_at,
      linkTo: flow ? `/admin/flows/${flow.id}` : undefined,
    });
  }

  items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return items;
};

const FlowsActivity = () => {
  const fetch = useCallback(fetchFlowActivity, []);
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <SectionActivityFeed section="Task Flows" fetchFn={fetch} />
    </div>
  );
};

export default FlowsActivity;
