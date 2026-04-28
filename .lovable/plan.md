## Goal
In the Contact Pipeline editor (used on contact/client detail pages), give users a clear way to remove a stage's date when adding or editing it.

## Where
`src/components/admin/ContactPipeline.tsx` — the date popover that opens from each pipeline stage row (around lines 161–180). Today the popover only shows a calendar; there is no way to remove a date once one exists.

## Changes

1. **Add a "Clear date" action inside the popover**
   - Below the `CalendarPicker`, add a small footer row with a ghost button labeled "Clear date" (using the `X` icon from lucide).
   - Clicking it calls `onDateChange(stage.id, undefined)`, which already deletes the entry from `stageDates` (logic at lines 271–273 already handles `undefined`/missing dates by removing them — verify and adjust `onDateChange` handler if needed so passing `undefined` removes the key rather than writing an invalid value).
   - Close the popover after clearing (convert the `Popover` to a controlled `open` state so we can close it programmatically on both select and clear).

2. **Make the "edit date" affordance more discoverable**
   - The current pencil icon next to the formatted date is subtle. Keep the date pill but make the hover state slightly more prominent so users recognize it as editable.

3. **Allow setting a date even when none exists (optional safety)**
   - Today the date pill only renders when `stageDate` is truthy (line 161). If a stage has no date, there's no way to add one from this UI either. Confirm whether dates are auto-set when a stage is selected; if a stage can exist without a date, render a faint "Add date" button in the same slot so the new Clear/Set flow is symmetrical. (Quick code check during implementation will confirm; if dates are always auto-set on stage change, skip this sub-step.)

## Technical notes
- `onDateChange` signature is already `(stageId: string, date: Date | undefined) => void` — supports clearing.
- In the parent (`updateStageDates` / handler that wraps `onDateChange`), ensure that when `date` is `undefined`, the stage key is deleted from `stageDates` and persisted via the existing `clients.pipeline_stage_dates` update.
- Use controlled `Popover` (`open` / `onOpenChange`) so both "select date" and "clear date" close it.

## Out of scope
- No schema changes.
- No changes to how stages themselves are added/edited/reordered.
