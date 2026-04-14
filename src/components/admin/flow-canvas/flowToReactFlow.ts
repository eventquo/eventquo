import { type Node, type Edge } from "@xyflow/react";
import type { TriggerDef } from "@/lib/flow-triggers";
import { getTriggerDef } from "@/lib/flow-triggers";

export interface FlowStep {
  id: string;
  flow_id: string;
  sort_order: number;
  name: string;
  action_type: string;
  delay_days: number;
  delay_time: string;
  schedule_type: string;
  scheduled_date: string | null;
  status: string;
  subject: string | null;
  body: string | null;
  is_batch: boolean;
  conditions: any;
}

export interface FlowData {
  id: string;
  name: string;
  description: string | null;
  status: string;
  trigger_entity: string;
  trigger_event: string;
  trigger_type?: string;
  conditions: any;
  contact_count: number;
  org_id: string;
}

const NODE_SPACING_X = 300;
const NODE_START_X = 100;
const NODE_Y = 200;

/**
 * Converts our existing Flow + Steps state into React Flow nodes and edges.
 * DOES NOT mutate the original data structures.
 */
export function flowToReactFlow(
  flow: FlowData,
  steps: FlowStep[],
  stepCounts?: Record<string, { completed: number; scheduled: number; failed: number; skipped: number }>,
  edgeFilters?: Record<string, any>,
  onFilterClick?: (edgeId: string) => void,
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  // If V2 canvas data exists (triggers or folders), skip legacy node generation
  // Also skip legacy generation when there are no steps (new empty flow → show empty state guide)
  const conds = flow.conditions || {};
  const hasV2Data = (conds.canvas_triggers && Object.keys(conds.canvas_triggers).length > 0) ||
                    (conds.canvas_folders && Object.keys(conds.canvas_folders).length > 0);
  if (hasV2Data || steps.length === 0) {
    return { nodes, edges };
  }

  const triggerDef = getTriggerDef(flow.trigger_type || `${flow.trigger_entity}_${flow.trigger_event}`);

  // Trigger Node
  nodes.push({
    id: "trigger",
    type: "triggerNode",
    position: { x: NODE_START_X, y: NODE_Y },
    data: {
      flow,
      triggerDef,
    },
    draggable: true,
  });

  // Step Nodes
  const sortedSteps = [...steps].sort((a, b) => a.sort_order - b.sort_order);
  sortedSteps.forEach((step, index) => {
    const nodeId = `step-${step.id}`;
    const nodeType = step.action_type === "router" ? "routerNode" : "actionNode";
    nodes.push({
      id: nodeId,
      type: nodeType,
      position: { x: NODE_START_X + (index + 1) * NODE_SPACING_X, y: NODE_Y },
      data: {
        step,
        stepCounts: stepCounts?.[step.id],
        index,
        totalSteps: sortedSteps.length,
      },
      draggable: true,
    });

    // Edge from previous node
    const sourceId = index === 0 ? "trigger" : `step-${sortedSteps[index - 1].id}`;
    const edgeId = `edge-${sourceId}-${nodeId}`;
    edges.push({
      id: edgeId,
      source: sourceId,
      target: nodeId,
      sourceHandle: "right",
      targetHandle: "left",
      type: "customFilter",
      animated: flow.status === "live",
      style: { stroke: "hsl(var(--primary))", strokeWidth: 2 },
      data: {
        conditions: edgeFilters?.[edgeId] || null,
        onFilterClick,
      },
    });
  });

  return { nodes, edges };
}

/**
 * Finds a step ID from a React Flow node ID.
 */
export function nodeIdToStepId(nodeId: string): string | null {
  if (nodeId.startsWith("step-")) return nodeId.slice(5);
  return null;
}
