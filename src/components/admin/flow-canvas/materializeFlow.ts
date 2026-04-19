import { supabase } from "@/integrations/supabase/client";
import type { FolderAction } from "./FolderExpandedDialog";

/**
 * Materializes the V2 canvas (triggers + folders + folder_actions) into the
 * `flow_steps` table that the execution engine actually reads.
 *
 * Walks: start triggers → connected folders → downstream folders (in edge order),
 * then flattens each folder's actions into sequential flow_steps rows.
 *
 * Each generated step stores its origin in `conditions.canvas_action_id` and
 * `conditions.canvas_folder_id` so that:
 *   - re-runs preserve flow_step_runs history (stable IDs across saves)
 *   - the UI can roll up per-folder stats
 *
 * Returns a folder→stepIds map for stat aggregation, and the resulting steps.
 */

export interface CanvasTrigger {
  triggerValue?: string;
  behavior?: string;
  label?: string;
  tagId?: string;
  tagIds?: string[];
  subOption?: string;
}

export interface CanvasFolder {
  name: string;
  stepCount?: number;
}

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

export interface MaterializeInput {
  flowId: string;
  canvasTriggers: Record<string, CanvasTrigger>;
  canvasFolders: Record<string, CanvasFolder>;
  folderActions: Record<string, FolderAction[]>;
  edges: CanvasEdge[];
}

export interface PullTriggerRoute {
  /** canvas trigger node id (the pull trigger) */
  triggerNodeId: string;
  /** trigger event metadata for matching at runtime */
  triggerValue: string;
  subOption?: string;
  tagIds?: string[];
  /** stepId of the first action in the folder this pull jumps to (null if pull isn't connected) */
  targetStepId: string | null;
  /** folderId of the jump target (for stat aggregation / debugging) */
  targetFolderId: string | null;
}

export interface StopTriggerRoute {
  triggerNodeId: string;
  triggerValue: string;
  subOption?: string;
  tagIds?: string[];
}

export interface MaterializeResult {
  /** Sequence of folder IDs in execution order (by edge traversal). */
  folderOrder: string[];
  /** folderId → stepIds (in order) generated for that folder. */
  folderStepIds: Record<string, string[]>;
  /** folderId → first stepId (entry point for pull jumps). */
  folderFirstStepId: Record<string, string>;
  /** Pull trigger routes — used by the engine to redirect enrolled contacts. */
  pullRoutes: PullTriggerRoute[];
  /** Stop trigger configurations — used to evict contacts mid-flow. */
  stopRoutes: StopTriggerRoute[];
  /** total flow_steps rows after materialization. */
  totalSteps: number;
}

/**
 * Build a topologically-ordered list of folder IDs starting from connected
 * "start" triggers, walking outgoing edges.  Each folder appears at most once.
 */
function orderFoldersByEdges(input: MaterializeInput): string[] {
  const { canvasTriggers, canvasFolders, edges } = input;

  // Build adjacency map: source → [targets in deterministic order]
  const adj: Record<string, string[]> = {};
  for (const e of edges) {
    if (!e?.source || !e?.target) continue;
    (adj[e.source] = adj[e.source] || []).push(e.target);
  }

  const folderIds = new Set(Object.keys(canvasFolders));
  const visited = new Set<string>();
  const ordered: string[] = [];

  // Identify pull/stop trigger node IDs — these are NEVER walked through during
  // forward traversal. Pulls only redirect when their event fires; stops only
  // remove contacts. They must not block or consume flow progression.
  const skipNodeIds = new Set<string>();
  for (const [id, t] of Object.entries(canvasTriggers)) {
    const beh = t?.behavior || "start";
    if (beh === "pull" || beh === "stop") skipNodeIds.add(id);
  }

  // BFS from each start trigger, skipping over pull/stop trigger nodes entirely
  const startTriggerIds = Object.entries(canvasTriggers)
    .filter(([, t]) => (t?.behavior || "start") === "start")
    .map(([id]) => id);

  const queue: string[] = [...startTriggerIds];
  while (queue.length > 0) {
    const node = queue.shift()!;
    const targets = adj[node] || [];
    for (const t of targets) {
      if (skipNodeIds.has(t)) continue; // pull/stop nodes are invisible to forward flow
      if (folderIds.has(t) && !visited.has(t)) {
        visited.add(t);
        ordered.push(t);
        queue.push(t);
      } else if (!folderIds.has(t) && !visited.has(t)) {
        // pass-through (e.g. trigger→trigger), keep walking
        visited.add(t);
        queue.push(t);
      }
    }
  }

  // Append any folders that had no path from a start trigger (orphans) so they
  // still get persisted but at the end. They won't run unless connected.
  for (const id of folderIds) {
    if (!visited.has(id)) {
      ordered.push(id);
    }
  }

  return ordered;
}

/**
 * Build pull trigger routes: each pull trigger node connected by an edge to a
 * folder stores (trigger event metadata) → (target folder's first stepId).
 * Pull triggers without an outgoing folder edge are ignored.
 */
function buildPullRoutes(
  input: MaterializeInput,
  folderFirstStepId: Record<string, string>,
): PullTriggerRoute[] {
  const { canvasTriggers, canvasFolders, edges } = input;
  const folderIds = new Set(Object.keys(canvasFolders));
  const routes: PullTriggerRoute[] = [];

  for (const [nodeId, t] of Object.entries(canvasTriggers)) {
    if ((t?.behavior || "start") !== "pull") continue;
    // Find first edge from this pull trigger to a folder
    const edge = edges.find((e) => e.source === nodeId && folderIds.has(e.target));
    const targetFolderId = edge?.target || null;
    const targetStepId = targetFolderId ? folderFirstStepId[targetFolderId] || null : null;
    routes.push({
      triggerNodeId: nodeId,
      triggerValue: t?.triggerValue || "",
      subOption: t?.subOption,
      tagIds: t?.tagIds?.length ? t.tagIds : (t?.tagId ? [t.tagId] : []),
      targetStepId,
      targetFolderId,
    });
  }
  return routes;
}

function buildStopRoutes(input: MaterializeInput): StopTriggerRoute[] {
  const { canvasTriggers } = input;
  const routes: StopTriggerRoute[] = [];
  for (const [nodeId, t] of Object.entries(canvasTriggers)) {
    if ((t?.behavior || "start") !== "stop") continue;
    routes.push({
      triggerNodeId: nodeId,
      triggerValue: t?.triggerValue || "",
      subOption: t?.subOption,
      tagIds: t?.tagIds?.length ? t.tagIds : (t?.tagId ? [t.tagId] : []),
    });
  }
  return routes;
}

/** Map a FolderAction.actionType to a flow_steps.action_type enum value. */
function normalizeActionType(actionType: string): string {
  // All FolderExpandedDialog action types already match the enum.
  return actionType;
}

/** Robust UUID v4 generator with fallback for environments where crypto.randomUUID is missing. */
function generateUuid(): string {
  if (typeof globalThis !== "undefined" && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  // RFC4122 v4 fallback
  const bytes = new Uint8Array(16);
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Replace flow_steps for `flowId` with rows derived from canvas folders.
 * Preserves `flow_step_runs` history for actions whose canvas_action_id is unchanged.
 */
export async function materializeFlowToSteps(
  input: MaterializeInput,
): Promise<MaterializeResult> {
  const { flowId, folderActions, canvasFolders } = input;
  const folderOrder = orderFoldersByEdges(input);

  // Fetch existing steps so we can keep stable IDs (preserves run history)
  const { data: existingSteps } = await (supabase.from("flow_steps") as any)
    .select("id, conditions")
    .eq("flow_id", flowId);

  const existingByCanvasId = new Map<string, string>();
  for (const row of (existingSteps as any[]) || []) {
    const canvasId = row?.conditions?.canvas_action_id;
    if (canvasId) existingByCanvasId.set(canvasId, row.id);
  }

  // Pre-pass: collect any template IDs referenced by email/sms actions so we can
  // resolve their body/subject from message_templates. Without this, the engine
  // sends an empty email body (only the compliance footer is appended).
  const templateIds = new Set<string>();
  for (const folderId of folderOrder) {
    const actions = folderActions[folderId] || [];
    for (const action of actions) {
      const tid = action?.config?.templateId;
      if (tid && typeof tid === "string") templateIds.add(tid);
    }
  }
  const templatesById = new Map<string, { subject: string | null; body: string | null }>();
  if (templateIds.size > 0) {
    const { data: tmpls } = await (supabase.from("message_templates") as any)
      .select("id, subject, body")
      .in("id", [...templateIds]);
    for (const t of (tmpls as any[]) || []) {
      templatesById.set(t.id, { subject: t.subject ?? null, body: t.body ?? null });
    }
  }

  const folderStepIds: Record<string, string[]> = {};
  const rowsToUpsert: any[] = [];
  const keepStepIds = new Set<string>();
  let sortOrder = 0;

  for (const folderId of folderOrder) {
    folderStepIds[folderId] = [];
    const actions = folderActions[folderId] || [];
    const folderName = canvasFolders[folderId]?.name || "Folder";

    for (const action of actions) {
      const canvasId = `${folderId}::${action.id}`;
      const existingId = existingByCanvasId.get(canvasId);
      // Generate UUID client-side for new rows since upsert with onConflict
      // can send explicit null id and bypass the column default.
      const stepId = existingId || generateUuid();

      const cfg = action.config || {};
      const tmpl = cfg.templateId ? templatesById.get(cfg.templateId) : null;
      const resolvedSubject = cfg.subject ?? tmpl?.subject ?? null;
      const resolvedBody = cfg.body ?? cfg.message ?? tmpl?.body ?? null;

      // Map UI delay modes → engine schedule_type / scheduled_date
      let scheduleType = cfg.schedule_type || "delay";
      let scheduledDate: string | null = cfg.scheduled_date || null;
      let resolvedDelayDays = action.delayDays || 0;
      if (action.actionType === "delay") {
        const dm = cfg.delayMode || "days";
        if (dm === "specific_date" && cfg.specificDate) {
          scheduleType = "specific_date";
          scheduledDate = cfg.specificDate;
          resolvedDelayDays = 0;
        } else if (dm === "contact_date") {
          scheduleType = "contact_date";
          scheduledDate = null;
          resolvedDelayDays = 0;
        }
      }

      const row: any = {
        id: stepId,
        flow_id: flowId,
        sort_order: sortOrder++,
        name: action.name || folderName,
        action_type: normalizeActionType(action.actionType),
        delay_days: resolvedDelayDays,
        delay_time: cfg.delay_time || "09:00:00",
        schedule_type: scheduleType,
        scheduled_date: scheduledDate,
        status: "live",
        subject: resolvedSubject,
        body: resolvedBody,
        is_batch: cfg.is_batch ?? true,
        conditions: {
          ...(cfg.conditions || {}),
          canvas_action_id: canvasId,
          canvas_folder_id: folderId,
          template_id: cfg.templateId ?? null,
          // Forward the entire action config so the engine can read new options
          // (delay modes, sender, multi-tag, pipeline, assign, note, etc.)
          action_config: cfg,
        },
      };

      rowsToUpsert.push(row);
      keepStepIds.add(stepId);
    }
  }

  // Delete steps that are no longer represented in the canvas
  const allExistingIds = ((existingSteps as any[]) || []).map((s) => s.id);
  const toDelete = allExistingIds.filter((id) => !keepStepIds.has(id));
  if (toDelete.length > 0) {
    await (supabase.from("flow_steps") as any).delete().in("id", toDelete);
  }

  // Upsert new/updated rows. Use upsert on id so existing rows preserve runs.
  if (rowsToUpsert.length > 0) {
    const { data: upserted, error } = await (supabase.from("flow_steps") as any)
      .upsert(rowsToUpsert, { onConflict: "id" })
      .select("id, conditions");

    if (error) {
      console.error("[materializeFlow] upsert error", error);
      throw error;
    }

    // Build folderStepIds map from the actual returned IDs in canvas order
    const idByCanvasId = new Map<string, string>();
    for (const row of (upserted as any[]) || []) {
      const cid = row?.conditions?.canvas_action_id;
      if (cid) idByCanvasId.set(cid, row.id);
    }
    for (const folderId of folderOrder) {
      const actions = folderActions[folderId] || [];
      folderStepIds[folderId] = actions
        .map((a) => idByCanvasId.get(`${folderId}::${a.id}`))
        .filter((id): id is string => Boolean(id));
    }
  }

  // Compute first-step IDs per folder for pull jump targets
  const folderFirstStepId: Record<string, string> = {};
  for (const folderId of folderOrder) {
    const ids = folderStepIds[folderId] || [];
    if (ids.length > 0) folderFirstStepId[folderId] = ids[0];
  }

  const pullRoutes = buildPullRoutes(input, folderFirstStepId);
  const stopRoutes = buildStopRoutes(input);

  return {
    folderOrder,
    folderStepIds,
    folderFirstStepId,
    pullRoutes,
    stopRoutes,
    totalSteps: rowsToUpsert.length,
  };
}
