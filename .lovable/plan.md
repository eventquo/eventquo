## Goal

Move the Event Budget out of the Event Details page into its own tab, and replace the single-color progress bar with a stacked Paid / Yet-to-Pay bar that lives inside the new tab.

## Changes

### 1. New "Budget" tab on the event detail page
File: `src/pages/admin/AdminTripDetail.tsx`

- Add `"budget"` to the `activeTab` union type.
- Add a tab entry in the `allTabs` array (after Details, with a `DollarSign` icon, label "Budget"), gated by `isEventTabEnabled("event_budget")` and current `event_budget` card visibility / `PlannerQuo` persona rule (same gating as today).
- Add a new `activeTab === "budget"` branch in the conditional render that shows:
  - The new stacked budget bar (see #3) at the top.
  - `<EventBudgetSection tripId={...} onTotalsChange={...}>` inside a `rounded-xl border bg-card p-6` wrapper.
  - The "Full Budget Report" button currently rendered inline.
- Remove the inline `EventBudgetSection` block (lines ~1182–1191) from the Details view so the budget no longer appears on Event Details.
- Remove the `budgetInfo={...}` prop passed to `<CoverPhotoHeader>` so the live bar no longer shows on Event Details.

### 2. Track Paid vs Unpaid totals
File: `src/components/admin/EventBudgetSection.tsx`

- Extend `onTotalsChange` callback signature to `(total, count, paid) => void`. `paid` = sum of `deposit_amount` across items.
- Update the existing `useEffect` that already computes `total` (line ~140) to also compute `paid` and pass it through.
- Update the call site in `AdminTripDetail.tsx` to store `eventBudgetPaid` in state alongside `eventBudgetTotal`.

### 3. Stacked Paid / Yet-to-Pay bar component
New file: `src/components/admin/EventBudgetBar.tsx`

- Props: `{ budget: number; spent: number; paid: number; title?: string }`.
- Render a single horizontal bar with two stacked segments inside a muted track:
  - Paid segment: solid `bg-primary`, width = `paid / budget * 100%`.
  - Yet-to-be-paid segment: lighter shade `bg-primary/30`, width = `(spent - paid) / budget * 100%`.
  - Track background `bg-muted` represents "left to allocate".
  - If `spent > budget`, swap to `bg-destructive` for the overflowing portion.
- Show a small legend underneath: "Paid $X • Yet to pay $Y • $Z left" (or "$N over" when over budget) and a percentage label.
- Use semantic tokens only (`primary`, `primary/30`, `muted`, `destructive`, `foreground`, `muted-foreground`).

Render this component at the top of the Budget tab in `AdminTripDetail.tsx`.

### 4. Cleanup of the old single-color bar
File: `src/components/admin/CoverPhotoHeader.tsx`

- Leave the `BudgetInfo` prop interface in place for now (still used elsewhere if any), but since `AdminTripDetail` no longer passes it, the bar will no-op there. No visual change needed unless we want to delete the dead code — optional cleanup.

## Out of scope

- No changes to budget data model, RLS, CSV import, or `EventBudgetSection` table UI.
- No changes to the top sticky "Event Budget" progress bar on other pages — only the event detail page bar is moved/restyled.

## Files touched

- `src/pages/admin/AdminTripDetail.tsx` — new tab, remove inline budget + cover bar prop
- `src/components/admin/EventBudgetSection.tsx` — extend `onTotalsChange` with `paid`
- `src/components/admin/EventBudgetBar.tsx` — new stacked bar component
