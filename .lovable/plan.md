# Budget CSV Import

Add a CSV importer to the Event Budget section that accepts both **file upload** and **paste**, modeled after the existing Itinerary and Expense importers. It will be smart about Planning Pod–style exports (the format you uploaded) while also supporting plain budget CSVs.

## Where it lives

- New button **"Import CSV"** next to the existing "+ Add Item" button in `EventBudgetSection.tsx` (event-scoped, so items import directly into the current event's budget).
- New component: `src/components/admin/BudgetCsvImportDialog.tsx` (mirrors `ExpenseCsvImportDialog` patterns).

## Planning Pod format handling

Looking at your file, it has these quirks the importer must handle:

```text
Line Item, Estimated, Negotiated, Actual, Paid To Date, Balance Due
Bridal Dress …,         1500, 0, 0, 0, 0     ← real item
TOTAL,                  3100, 0, 0, 0, 0     ← subtotal row (skip)
Beauty/Grooming,           0, 0, 0, 0, 0     ← category header (all zeros, no $ values)
TOTAL,                     0, 0, 0, 0, 0     ← empty subtotal (skip)
Bride's Hair,            150, 0, 0, 0, 0     ← items belonging to "Beauty/Grooming"
```

Rules the parser will apply:

1. **Skip rows where `Line Item = "TOTAL"`** (case-insensitive).
2. **Detect category headers**: a row whose Estimated/Negotiated/Actual/Paid/Balance are all `0` AND whose name matches an existing org budget category (case-insensitive, fuzzy) OR is followed immediately by a `TOTAL` row with all zeros. That row becomes the active category for subsequent items, and is **not** imported as an item.
3. **Strip giant inline notes** like the long "Due Dates Title…" blob in row 96 — keep first 500 chars, drop the rest into the item's `notes` field rather than `item_name`.
4. **Auto-map category** to the closest existing `event_budget_categories` row for the org. If no match, create the category (or let the user pick a default in the mapping step).

## Column mapping (configurable)

Auto-detect by header name, then let the user override in a mapping step:

| CSV column            | Maps to (`trip_vendors`)              |
|-----------------------|---------------------------------------|
| Line Item / Item / Description | `item_name` (required)        |
| Estimated / Budget    | `estimated_budget`                    |
| Negotiated / Quoted   | (preferred for `cost` if present)     |
| Actual / Final        | `cost` (fallback if no Negotiated)    |
| Paid To Date / Paid   | `deposit_amount`                      |
| Category              | `category` (if column exists, overrides section-header detection) |
| Vendor                | match by name to existing vendor → `vendor_id`; else stored in notes |
| Notes                 | `notes`                               |
| Confirmation #        | `confirmation_number`                 |

## Importer flow (4 steps, same UX pattern as Itinerary/Expense)

1. **Upload / Paste** — drag-drop `.csv/.tsv/.txt`, click to browse, OR paste into a textarea and click "Parse pasted data". Delimiter auto-detected (`,` or `\t`).
2. **Map** — show detected columns with dropdowns to remap; show category auto-match preview with editable category per row group; toggles:
   - "Skip TOTAL / subtotal rows" (on by default)
   - "Treat all-zero rows as category headers" (on by default)
   - "Create missing categories" (on by default)
   - Default category fallback dropdown
3. **Preview** — table of parsed items: name, category, estimated, cost, paid. Counts: imported / skipped / category-headers-detected. Show first 50 + "…and N more".
4. **Import** — batch insert into `trip_vendors` (chunks of 50) with `trip_id`, `org_id`, `item_name`, `category`, `estimated_budget`, `cost`, `deposit_amount`, `notes`, `charge_mgmt_fee: true` (default). Any new categories inserted into `event_budget_categories` first.

After import: refresh the budget section and toast `Imported N items into M categories`.

## Files

- **New**: `src/components/admin/BudgetCsvImportDialog.tsx`
- **Edit**: `src/components/admin/EventBudgetSection.tsx` — add "Import CSV" button + state to open dialog + `onImported` refresh.

No DB migration needed — uses existing `trip_vendors` and `event_budget_categories` tables.

## Open questions before I build

1. For the **Negotiated vs Actual** columns — should "Negotiated" populate `cost` when present (your file has Negotiated all-zero so Actual would win), or should I always prefer "Actual"?
2. For the long inline blob in row 96 ("Due Dates Title…") — keep the short item name and stash the blob in `notes`, OR skip rows where the name exceeds e.g. 200 chars and let the user re-add manually?
3. If a category in the CSV (like "Beauty/Grooming") doesn't exist yet for the org — **auto-create** it, or require the user to pre-create categories and map unknowns to "Uncategorized"?