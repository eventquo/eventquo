

## Auto-Pilot CRM Migration System

A "Receiver-First" migration system: build the Lovable backend + dashboard first, then generate a Chrome Extension that scrapes competitor CRMs and pipes data into EventQuo.

### Scope at a glance

```text
Chrome Extension                Lovable (EventQuo)
───────────────────             ────────────────────
[popup.html]  Start ──▶ [content.js] scrape page
                              │
                              ▼
                        [background.js] POST
                              │
                              ▼
        ─────────────────▶ /functions/v1/migrate-data
                              │ (AI field mapping)
                              ▼
                        migration_runs ──┐
                        migration_items ─┤── Realtime
                              │          │
                              ▼          ▼
                        Staging review ──▶ Approve ──▶ contacts / trips / invoices
```

### Step 1 — Database (migration tables + AI mapper)

New tables (org-scoped, RLS enforced):

- `migration_runs` — one row per migration session
  - `id`, `org_id`, `user_id`, `source` (text, e.g. "honeybook"), `status` (`active` | `paused` | `completed` | `failed`), `connection_token` (uuid, used by extension to authenticate), `total_scraped`, `total_imported`, `started_at`, `completed_at`, `last_heartbeat_at`
- `migration_items` — one row per scraped record
  - `id`, `run_id`, `org_id`, `entity_type` (`contact` | `event` | `invoice` | `note`), `raw_payload` (jsonb), `mapped_payload` (jsonb), `status` (`scraped` | `mapped` | `approved` | `imported` | `skipped` | `error`), `target_id` (uuid, points at created contact/trip/invoice), `error_message`, `created_at`

RLS:
- Admins can manage rows where `org_id = get_user_org_id()`
- Add both tables to `supabase_realtime` publication so the dashboard updates live

### Step 2 — Edge functions

All public to the extension (no JWT) — auth happens via the per-run `connection_token`.

1. **`migrate-connect`** (POST)
   - Body: `{ connection_token }`
   - Verifies the token, marks `last_heartbeat_at = now()`, returns `{ org_id, run_id, source }`
   - Used by `background.js` on first load to confirm the link is alive (drives the green "Connection Status" dot)

2. **`migrate-data`** (POST) — the "Landing Dock"
   - Body: `{ connection_token, entity_type, records: [...] }`
   - Validates token, looks up `run_id` + `org_id`
   - Calls Lovable AI (`google/gemini-3-flash-preview` via the AI Gateway) with a structured tool-call schema to map raw fields → EventQuo fields:
     - contact → `{ first_name, last_name, email, phone, notes, tags }`
     - event → `{ name, event_date, venue, status }`
     - invoice → `{ amount, status, due_date, line_items }`
   - Inserts each record into `migration_items` with `status='mapped'` and the `mapped_payload`
   - Returns `{ inserted: N, run_total: M }` so the popup can show the live count
   - Handles AI gateway 402/429 by storing `status='error'` with the error message — never blocks the extension

3. **`migrate-approve`** (POST, JWT-protected)
   - Body: `{ run_id, item_ids?: [] }` (omit `item_ids` to approve all `mapped` items)
   - For each item, inserts into the real table (`clients`, `trips`, or `invoices`) using the existing org's schema and RLS
   - Updates each item to `status='imported'`, sets `target_id`
   - Bumps `migration_runs.total_imported`

`supabase/config.toml` adds `verify_jwt = false` for `migrate-connect` and `migrate-data`; `migrate-approve` keeps JWT verification on.

### Step 3 — Migration Dashboard UI

New route: `/admin/migration-dashboard` (admin-only, added to the existing admin nav under Settings → Tools).

- **Header**: "CRM Migration" with a Beta badge (per the AI visual language memory — purple/blue gradient, frosted-glass card)
- **Connection Status pill**: red/green dot driven by `migration_runs.last_heartbeat_at` within the last 30 s
- **Start Migration card**:
  - Source dropdown (HoneyBook, Dubsado, Aisle Planner, 17hats, "Other")
  - "Generate Connection Token" → creates a `migration_runs` row, displays the token + a "Copy" button (this is what the extension popup asks for)
  - Step-by-step install instructions with a "Download Extension" button (see Step 5)
- **Live Progress Feed**:
  - Subscribes to `migration_items` via Supabase Realtime, filtered by `run_id`
  - Each new row animates in: `✅ Sarah Jones — Contact mapped`
  - Live counters: Scraped / Mapped / Imported / Errors
- **Review & Approve table**:
  - Tabs: Contacts / Events / Invoices / Errors
  - Shows `raw_payload` next to `mapped_payload` so the user can spot bad mappings
  - Per-row Edit (tweak `mapped_payload` JSON), Skip, or Approve
  - Bulk "Approve All" calls `migrate-approve` with no `item_ids`
- **Duplicate awareness**: before insert, `migrate-approve` checks existing contacts by email and flags duplicates as `skipped` with a reason — surfaced in the Errors tab

### Step 4 — Chrome Extension (Manifest V3)

Built inside the repo at `/extension/`, packaged into `/public/eventquo-migrator.zip` via `nix run nixpkgs#zip` (per chrome-extension guidance).

Files:
- **`manifest.json`** — MV3, permissions: `scripting`, `storage`, `tabs`, `activeTab`; host permissions for the supported CRM domains (HoneyBook, Dubsado, Aisle Planner, 17hats)
- **`popup.html` / `popup.js`**
  - Token input (paste from dashboard) + "Connect" button → calls `migrate-connect`, stores `{token, org_id, run_id, source}` in `chrome.storage.local`, flips the dot to green
  - "Start Migration" button → sends a message to the active tab's `content.js`
  - Live counter ("Imported: 47 / 312")
  - "Pause" / "Stop" buttons
- **`content.js`** — domain-aware scraper
  - Per-CRM selectors for the contact/event/invoice list pages
  - "Walk" mode: opens each profile in the same tab, scrapes detail fields, then goes back
  - **Auto-Pager**: after each list page, looks for `[aria-label="Next"]`, `.pagination-next`, or `button:contains("Next")` and clicks it; stops when the button is missing/disabled
  - Sends batches of 10 records via `chrome.runtime.sendMessage` to the background worker
  - Throttles to ~1 record/sec to look human and stay under rate limits
- **`background.js`** — service worker
  - Receives batches, POSTs to `https://<project>.supabase.co/functions/v1/migrate-data` with the stored token
  - Retries with exponential backoff on 5xx; surfaces 4xx to the popup as a toast
  - Heartbeat: pings `migrate-connect` every 20 s while a run is active

In-app download uses the fetch+blob pattern (per chrome-extension guidance) so the preview environment serves the ZIP correctly.

### Step 5 — Walk & Scrape logic (Auto-Pager)

Built into `content.js` from day one rather than bolted on later:

1. On "Start", detect page type (`list` vs `detail`) by URL pattern.
2. On a list page: collect all profile links, then for each link `window.location = href`, wait for the detail page to render (MutationObserver on a known root selector), scrape, then `history.back()`.
3. After the list is exhausted, look for the Next-page control. If found and enabled → click and repeat. If not → send a `migration_complete` message; popup shows "Done — 312 records imported".
4. Resilience: every scraped record + the current pagination cursor is checkpointed to `chrome.storage.local`, so if the tab is closed mid-run the user can hit "Resume" and pick up where they left off.

### What gets built

- 1 migration with the two new tables, RLS, realtime publication, and indexes on `(run_id, status)`
- 3 edge functions: `migrate-connect`, `migrate-data`, `migrate-approve`
- 1 new admin page: `src/pages/admin/AdminMigrationDashboard.tsx` + a route entry and nav link
- 1 component: `src/components/admin/migration/LiveProgressFeed.tsx` (realtime subscription)
- 1 component: `src/components/admin/migration/ReviewApproveTable.tsx`
- Extension bundle in `/extension/` packaged to `/public/eventquo-migrator.zip`
- README inside the extension folder with the Load Unpacked instructions

### Notes & guardrails

- AI mapping uses the cheap default (`google/gemini-3-flash-preview`) and falls back to a hand-written field-name heuristic if the AI call fails — the migration never stalls on AI errors.
- Connection tokens are single-use per run and revocable from the dashboard ("Disconnect" sets `status='completed'`).
- Scraping respects each CRM's UI rate; this tool is for users migrating their *own* data out of CRMs they're paying for — the extension will display a confirmation reminding them of that on first run.
- Nothing writes to `clients` / `trips` / `invoices` until the user clicks Approve, so a bad scrape is never destructive.

