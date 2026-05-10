
## Event Budget Refactor

Transition the current vendor-centric event cost tracker into a flexible, item-centric **Event Budget** so planners can log any expense (Wedding Dress, DIY decor, Photography Package) — with or without a linked vendor — track Estimated vs. Actual vs. Paid, and roll up subtotals by category.

### 1. Database changes (migrate in place)

We will keep `trip_vendors` / `trip_vendor_payments` to preserve existing data, payments, RLS, and the budget PDF — but extend them to be item-centric.

**`trip_vendors` additions:**
- `item_name` text — e.g. "Wedding Dress"
- `category` text — selected from new budget categories
- `estimated_budget` numeric default 0
- `vendor_id` made **nullable** (drop the `(trip_id, vendor_id)` unique constraint; replace with index)
- Backfill: for existing rows, set `item_name = vendors.name`, `category = vendors.category`

`cost` continues to act as **Contract / Actual Price**. `trip_vendor_payments` already links to `trip_vendor_id` — no change needed; payments naturally hang off each line item.

**New `event_budget_categories` table** (org-scoped, editable in Settings):
- `org_id`, `name`, `sort_order`, `is_default`
- Seeded per org on first use with: Attire, Catering, Venue, Decor, Photography & Video, Music & Entertainment, Florals, Stationery, Transportation, Gifts & Favors, Beauty, Officiant, Rentals, Other.

**New `trip_category_targets` table** (per-event category budget targets):
- `trip_id`, `category` (text), `target_amount` numeric
- Unique on (trip_id, category)
- RLS mirrors `trip_vendors` (admin/staff/client read on owned trip).

### 2. UI changes

**Replace `TripVendorsSection.tsx` → `EventBudgetSection.tsx`** (keeps the old file's data fetching scaffolding; renames the card to "Event Budget"):

- **Grouped list by category.** For each category section:
  - Sub-header with category name + "Target: $X / Actual: $Y / Paid: $Z" pill (target editable inline).
  - Each line item row shows: Item Name (with optional vendor chip), Estimated, Actual, Paid, Balance, due-date warning.
  - "+ Add item" button per category; top-level "+ Add item" opens the dialog with empty category.
- **Grand total footer**: Total Estimated vs Total Actual vs Total Paid vs Remaining Balance, with over/under-budget delta in red/green.

**Add/Edit Budget Item modal** (refactor of current edit-vendor dialog):
- Category (dropdown, populated from `event_budget_categories` + "Manage categories…").
- Item Name (text, required).
- Estimated Budget (number).
- Contract / Actual Price (number) — replaces "Cost".
- Deposit Amount, Balance Due Date (existing).
- **Link Vendor (optional)** — searchable dropdown from org vendors. Loose link: just stores `vendor_id`; editing item name/category does not touch the vendor record. If linked, show a small "Vendor: X" chip with quick-open and unlink button.
- Charge management fee toggle (existing, kept).
- Payments section at the bottom (existing `VendorPaymentsManager`, renamed `BudgetItemPayments`) — operates on the same `trip_vendor_payments` rows.

**Settings:** small "Budget Categories" panel under Admin Settings to add/rename/reorder categories.

### 3. Behavior & rollups

- An item with no `vendor_id` is a standalone expense (dress, DIY).
- Subtotals computed in the client from line items; category target comes from `trip_category_targets`.
- "Create Payment To-Do" in `EventBudgetReport` keeps working — title becomes `Pay balance for {item_name}` (falls back to vendor name if item_name empty).
- `generate-budget-report-pdf` edge function updated to group by `category` and use `item_name`.

### 4. Compatibility / migration safety

- All existing rows remain valid; `vendor_id` stays populated for them, `item_name`/`category` backfilled from vendor.
- Existing components that read `trip_vendors` (`EventBudgetReport`, vendor timeline, etc.) keep working — they just gain `item_name` and `category` fields.
- No breaking change to `trip_vendor_payments`, RLS, or PDF report data shape (additive only).

### Files touched (technical)

```text
NEW migration:
  - alter trip_vendors (add item_name, category, estimated_budget, drop unique, vendor_id nullable)
  - create event_budget_categories (+ RLS, seed function)
  - create trip_category_targets (+ RLS)

NEW src/components/admin/EventBudgetSection.tsx       (replaces TripVendorsSection usage)
NEW src/components/admin/BudgetItemDialog.tsx         (add/edit item)
NEW src/components/admin/BudgetCategoriesSettings.tsx (settings panel)
RENAME VendorPaymentsManager → BudgetItemPayments (thin wrapper kept for vendor pages)

EDIT src/components/admin/EventBudgetReport.tsx       (group by category, use item_name)
EDIT supabase/functions/generate-budget-report-pdf/   (group by category, item_name)
EDIT src/pages/admin/AdminSettings.tsx                (mount categories panel)
EDIT consumers of TripVendorsSection (event detail page) to import EventBudgetSection
```

### Out of scope
- No changes to vendor directory, vendor portal, or vendor-side timeline beyond reading the renamed fields.
- No automatic syncing of vendor cost ↔ item actual price (loose link, per your choice).
