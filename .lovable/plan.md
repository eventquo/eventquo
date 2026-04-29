## What's broken

I traced the problem on a real flow in your account ("Untitled Flow", folder with two actions: Change Lead Type → Change Pipeline Stage). For the affected enrollment:

- The contact's `client_type` is still `lead` (should have become `cold_lead`)
- The contact's `pipeline_stage_id` is still null (no pipeline stage applied)
- One step run was marked `completed`, the other `skipped`
- Edge function log: `Enrollment 5a218f4e... is no longer active (status: completed), skipping run...`

There are two separate bugs causing this:

### Bug 1 — Steps run out of order, then enrollment is closed prematurely

In `supabase/functions/process-flows/index.ts`, the runner queries due step runs without an `ORDER BY sort_order`. When a folder produces multiple steps that all become due at the same `scheduled_at` (which is exactly what happens for instant actions like Change Lead Type / Change Pipeline Stage with `delayDays: 0`), Postgres returns them in arbitrary order.

In your case the engine processed the second action first. After it finished, `scheduleNextStep` looked for any step with a higher `sort_order`, found none, and marked the enrollment `completed`. When the loop got to the first action, the `freshEnrollment.status !== "active"` check fired and the run was skipped — so Change Lead Type never executed.

This affects any flow with two or more "instant" actions in the same folder (change lead type, change pipeline stage, add tag, remove tag, assign member, add note, webhook, send push, update contact).

### Bug 2 — Change Pipeline Stage was saved with an empty `stageId`

The stored config is `{ clientType: "cold_lead", stageId: "" }`. The handler returns early when `stageId` is empty, so even when this step did run it did nothing. The UI lets you save the action without picking a stage, so users get a silent no-op.

## Fix

### 1. Order due step runs by `sort_order`

In `runScheduledSteps` (around line 1347), add `.order("flow_steps(sort_order)", { ascending: true })` to the query and also order by `scheduled_at` to keep deterministic execution. This guarantees that within an enrollment, steps execute in the canvas order.

### 2. Don't close an enrollment if earlier steps are still pending

In `scheduleNextStep` (around line 2483), before marking the enrollment `completed`, check whether the enrollment has any `scheduled` or `processing` step runs left. Only mark `completed` when there are truly no more pending runs. This is a belt-and-braces guard so the same race can't reappear from another path (e.g. the upfront backfill that pre-creates runs for all steps in a folder).

### 3. Validate the Change Pipeline Stage config

Two changes in `src/components/admin/flow-canvas/ActionConfigSidebar.tsx` (`ChangePipelineConfig`):
- Show an inline warning when `stageId` is empty: "Pick a stage — the action will be skipped without one."
- Mark the action as "incomplete" so it visually flags on the canvas.

Plus a small server-side log in `executeChangePipelineStage` so a missing `stageId` is visible in edge logs instead of silently returning.

### 4. One-time data fix for the existing broken enrollment

Mark the existing skipped/stuck enrollment back to `active` and re-queue the missed Change Lead Type run, so your test contact actually flips to `cold_lead` once you pick a pipeline stage. This is a small SQL update via the insert tool.

## Files touched

- `supabase/functions/process-flows/index.ts` — order-by fix + pending-runs guard + missing-stageId log
- `src/components/admin/flow-canvas/ActionConfigSidebar.tsx` — inline validation for Change Pipeline Stage
- One-time data correction for the affected enrollment

## What you should do after the fix

Open the Change Pipeline Stage action in the canvas and pick a stage from the dropdown. The action will then actually move the contact into that stage, and Change Lead Type will run before it as intended.
