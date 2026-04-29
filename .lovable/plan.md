# Tag-Group support on Tag Trigger + new Lead-Type Changed trigger

The Flow editor uses two trigger catalogs: `flow-triggers.ts` (legacy detail panel — already supports tag-group selection and a `lead_type` trigger) and `flow-triggers-v2.ts` (the **canvas Trigger** node — does NOT support tag groups, has no lead-type trigger). All real flow editing today goes through the canvas, so we extend v2 + the canvas config panel + the engine.

## 1. Tag Group selection on the Tag-Added trigger (canvas)

**`src/lib/flow-triggers-v2.ts`** — broaden `dynamicParam` from `"tag_select"` to `"tag_select" | "tag_or_group_select"` and update the `tag_added` trigger to use the new value.

**`src/components/admin/flow-canvas/TriggerConfigPanel.tsx`** — when `dynamicParam === "tag_or_group_select"`:
- Add a small mode toggle at the top of the picker: **Specific Tag(s)** ↔ **Tag Group**.
- "Specific Tag(s)" mode keeps today's multi-tag chip picker.
- "Tag Group" mode shows a `Select` listing org `tag_groups` with the count of tags it contains (`Layers` icon, same styling as legacy picker).
- Selecting a group writes `{ tagGroupId: <id>, tagIds: [], tagId: "" }`; selecting tags writes `{ tagGroupId: null, tagIds: [...] }` so existing extraction logic still works.
- Helper text: "Any tag in this group will trigger the flow."

**`src/pages/admin/AdminFlowDetail.tsx`**
- Pass new `tagGroups` prop and an `onTagGroupChange(nodeId, groupId)` handler down to `TriggerConfigPanel`.
- `handleTriggerTagGroupChange` updates `canvasTriggers[nodeId]` with `{ tagGroupId, tagId: "", tagIds: [] }`.
- Update `extractTriggerTagIds` and `getConnectedStartTriggerConfig` to also surface a `tagGroupId` (already partially handled via legacy `trigger_tag_type === "tag_group"` — extend so canvas triggers themselves can carry `tagGroupId`).
- Persist in `conditions.canvas_triggers[nodeId].tagGroupId`. The flow `conditions` already round-trips arbitrary fields, so no schema change.

**`supabase/functions/process-flows/index.ts`**
- `getConnectedStartTriggerTagConfig` already supports `tagGroupId` for legacy single-tag conditions. Extend it to also read `tagGroupId` from each connected canvas Start trigger node and union the resulting tag IDs (via `tags.group_id`) with explicit `tagIds`.
- Reactive enrollment (when a tag is added) — check existing handler in `process-flows`/the tag-added DB trigger so a new contact tag whose tag belongs to the group enrolls the contact. Backfill (`getEligibleContacts` line ~635) already converts `tagGroupId → tag_ids`; add the same logic to the reactive path.

## 2. New Lead-Type Changed trigger (canvas)

**`src/lib/flow-triggers-v2.ts`** — add:
```
{
  value: "contact_type_changed",
  label: "Lead Type Changed",
  entity: "contact",
  dbEvent: "type_changed",
  color: "amber",
  dynamicParam: "lead_type_select",
  dynamicLabel: "Trigger when changed to",
}
```
Plus a `TRIGGER_COLORS.contact_type_changed` entry.

**`TriggerConfigPanel.tsx`** — render `lead_type_select` as a `Select` populated from the org's `client_types` (lead types). Stores the chosen key on `canvasTriggers[nodeId].leadType`. Helper text: "Fires when a contact's lead type is changed to this value." Allow an "Any change" option that stores `leadType: ""` (fires on any type change).

**`AdminFlowDetail.tsx`**
- Load `client_types` for the org (already loaded for the legacy ConfigPanel as `orgClientTypes`); pass into `TriggerConfigPanel` as `leadTypes`.
- Add `handleTriggerLeadTypeChange(nodeId, leadType)` updating `canvasTriggers[nodeId].leadType`.

**Trigger node visuals** — `TriggerNodeV2.tsx` should render the chosen lead-type label as the sub-line (mirrors how it currently shows tag chips).

**Engine — `supabase/functions/process-flows/index.ts`**
The DB trigger `on_client_type_changed_trigger_flows` already invokes `process-flows` on every `client_type` change. Today the eligibility branch only runs during backfill. Two changes:
1. **Reactive enrollment**: When `process-flows` is invoked with `body = { event: "type_changed", client_id, new_type, old_type, org_id }` (we'll have the DB trigger pass these via the existing `invoke_edge_function` payload), enroll that single contact into any live flow whose connected Start trigger uses `type_changed` AND whose `leadType` filter is empty OR equals `new_type`.
2. **Filtering** in non-reactive paths: in `enrollNewEntities` / `getEligibleContacts` for the `type_changed` event, filter eligible contacts by `client_type === leadType` if a `leadType` is set on the canvas trigger.

**DB trigger update (migration)** — replace the body of `trigger_flow_processing` (or add a dedicated `trigger_flow_processing_type_changed`) so the type-change trigger calls `process-flows` with a JSON body:
```sql
PERFORM net.http_post(
  url := supabase_url || '/functions/v1/process-flows',
  headers := jsonb_build_object(...),
  body := jsonb_build_object(
    'event', 'type_changed',
    'client_id', NEW.id,
    'org_id', NEW.org_id,
    'new_type', NEW.client_type,
    'old_type', OLD.client_type
  )
);
```
`process-flows` reads these fields, scopes to `org_id`, and only enrolls the single named contact.

## 3. UI surfacing in the Trigger sidebar

**`src/components/admin/flow-canvas/TriggerSidebar.tsx`** — make sure the new `contact_type_changed` trigger appears in the picker list (it iterates `FLOW_TRIGGERS_V2`, so adding it there is enough).

## Technical Details

- All persistence uses the existing `flows.conditions` JSONB — no schema change needed beyond the optional DB-trigger payload tweak.
- Reactive `type_changed` reuses the existing `on_client_type_changed_trigger_flows` AFTER UPDATE trigger; only its body is altered to forward the contact + org context.
- Backfill semantics: when a flow with a `type_changed` Start trigger goes live, only contacts whose `client_type` already matches the configured `leadType` are backfilled (skip if `leadType` is empty → backfill nothing, since "changed to" implies a transition; a small "Backfill matching contacts" toggle stays out of scope).
- Tag-group reactive: the existing `tag_added` DB trigger already invokes `process-flows`; engine resolves `tagGroupId → tag_ids` once per request.
- Visual styling for the new trigger uses the existing amber/orange palette so it's distinguishable from the violet `contact_created` and teal `tag_added`.

## Files

**Edited**
- `src/lib/flow-triggers-v2.ts` — extend `dynamicParam` union, add `contact_type_changed` trigger + color
- `src/components/admin/flow-canvas/TriggerConfigPanel.tsx` — Tag/Tag-Group toggle, lead-type select, new props
- `src/components/admin/flow-canvas/TriggerNodeV2.tsx` — show selected tag-group / lead-type label on the node
- `src/pages/admin/AdminFlowDetail.tsx` — pass `tagGroups` + `leadTypes`, new handlers, persist `tagGroupId` / `leadType` in canvas triggers, extend `extractTriggerTagIds` / `getConnectedStartTriggerConfig`
- `supabase/functions/process-flows/index.ts` — resolve `tagGroupId` from canvas triggers; reactive `type_changed` enrollment with `leadType` filter
- `src/components/admin/flow-canvas/TriggerSidebar.tsx` — verify new trigger renders (no change if it already iterates the catalog)

**New migration**
- Update `trigger_flow_processing` (or add a sibling function) so the `client_type` AFTER UPDATE trigger forwards `{ event, client_id, org_id, new_type, old_type }` to `process-flows`.
