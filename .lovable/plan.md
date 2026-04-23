

## Test the Migration System Without a Real CRM

The migration backend just receives JSON records via `POST /migrate-data`. We don't need an actual competitor CRM — we can feed it synthetic data three different ways. I'll build all three so you can pick whichever feels right.

### 1. "Send Sample Data" button on the Migration Dashboard (easiest)

Add a **Test Mode** card to `/admin/migration-dashboard` that appears whenever a run is active. It contains:

- A dropdown: Contacts / Events / Guests / Floor Plans / Task Templates
- A number input: how many fake records to send (default 10)
- A **Send Sample Batch** button

Clicking it generates realistic fake records (using a tiny built-in faker — names, emails, venues, dates) and POSTs them to the existing `migrate-data` edge function using the active run's token. Results immediately appear in the Live Progress Feed and Review & Approve table — exactly as if the extension scraped them.

This is the fastest path: no extension install, no other browser tab needed.

### 2. "Test Page" inside EventQuo that the extension can scrape

Add a hidden route `/admin/migration-test-fixtures` that renders a static HTML page mimicking HoneyBook/Dubsado DOM structure (contact rows, event cards, guest tables, seating canvases). You can:

1. Install the extension
2. Open this page in another tab
3. Click Start Migration in the extension popup

The extension will scrape the fake page exactly as it would scrape a real CRM. This validates the **full end-to-end pipeline** including the extension's DOM scrapers.

### 3. cURL / Postman snippet (for power users)

Add a "Developer" collapsible on the dashboard that shows a copy-pasteable cURL command pre-filled with the active token and a sample payload, so you can hit `migrate-data` from a terminal.

### What I'll build

| File | Change |
|---|---|
| `src/components/admin/migration/TestModePanel.tsx` | New: dropdown + count + Send button + faker |
| `src/pages/admin/AdminMigrationDashboard.tsx` | Mount `<TestModePanel>` when a run is active |
| `src/pages/admin/MigrationTestFixtures.tsx` | New: scrapable fake-CRM HTML page |
| `src/App.tsx` | Add `/admin/migration-test-fixtures` route (admin-only) |

### How testing flows after this

1. Go to `/admin/migration-dashboard` → click **Start Migration**
2. Open the **Test Mode** card → pick "Contacts", count 25 → **Send Sample Batch**
3. Watch counters tick up in the Live Progress Feed
4. Switch to **Review & Approve** tab → see the 25 mapped contacts
5. Approve some → confirm they land in your real Contacts (with `[Imported]` tag so you can clean up)
6. Repeat for Events, Guests, Floor Plans, Templates

No second CRM account required. The only thing this won't exercise is the extension's DOM scraping selectors — for that, use option 2.

### Notes

- Sample data is clearly tagged `[TEST]` in names so it's easy to find and bulk-delete after.
- Test Mode panel only shows for super admins (so it's not exposed to real planners).
- Nothing changes in the edge functions — they already accept whatever JSON we send them.

