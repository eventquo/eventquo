## Redesigned Contact Filter Sheet

The current filter sheet shows ~15 fields in a flat grid — overwhelming and hard to scan. This redesign groups fields into collapsible sections, simplifies the visuals, and adds a new **cascading pipeline filter** so you can ask things like *"cold leads that hit Website Submission in the last 7 days."*

### 1. New cascading Pipeline filter (the headline feature)

A single filter card with three dependent steps:

```text
┌─ Pipeline activity ────────────────────────────────────┐
│  Step 1  Lead Type   [ Cold ▾ ]                         │
│  Step 2  Stage       [ Website Submission ▾ ]           │
│  Step 3  Reached     [ Last 7 days ▾ ]  → Custom range  │
└─────────────────────────────────────────────────────────┘
```

- **Step 1 — Lead Type**: pulls from your client types (Cold, Warm, Booked, etc.).
- **Step 2 — Stage**: only shows pipeline stages tied to the chosen lead type (uses `pipeline_stages.client_type_key`). Multi-select allowed.
- **Step 3 — Reached date**: same presets you have today (Today, Last 7 / 30 / 90 days, This month, Custom range, etc.). Defaults to "Any time" so you can also just filter by stage with no date.

**How matching works**: each contact stores a JSON map of `stage_id → date_reached` in `clients.pipeline_stage_dates`. We match a contact when any of its `pipeline_stage_dates[selected_stage_id]` falls inside the selected date window. No DB schema changes needed — the data is already there.

If you change the lead type, the stage selection clears so you don't end up with stale stages from the previous type.

### 2. Cleaner overall layout

The sheet becomes a small set of **collapsible sections** instead of one flat grid. Each section is collapsed by default unless it has an active filter (in which case it auto-expands and shows a dot).

```text
🔎 Filters · 3 active · 142 matching contacts        [Clear] [×]
─────────────────────────────────────────────────────
▾ Pipeline activity         ● 2 active
   (the cascading filter above)

▸ Basics                    Name · Email · Phone · Area code
▸ Status                    Read · Portal access · Email status
▸ Engagement                Created date · Days since emailed
▸ Tags & Type               Tags · (Type moves into Pipeline section)
▸ Custom fields             (only shown if you have any)

─────────────────────────────────────────────────────
🔖 Saved lists                              [Save current]
   [ Cold last 7d ] [ VIPs ] [ Stale 30d+ ]
```

Other tightening:
- "Type" moves out of the top of the grid and becomes Step 1 of the Pipeline section (no more duplicated type filter).
- The standalone "Pipeline Stage" multi-select is replaced by the cascading version (no more selecting stages without knowing which lead type they belong to).
- Boolean filters (Has Phone, Portal Access) get a single 3-state pill row (`Any · Yes · No`) sitting inline, not a full row each.
- Section headers show a count of active filters inside them, so you can tell at a glance where the active filters live.
- On mobile the sheet stays as the top-sliding sheet, but sections stack full-width and only one is open at a time (accordion behaviour) so you're not scrolling past empty fields.

### 3. Saved lists stay, but smarter

Saved filters keep working with no migration — the new pipeline filter is just another key in the same `filters` JSON. We add one default suggested list:
- **"New cold leads · last 7 days"** — pre-builds the cascading filter for you so people see how it works.

---

### Technical details

**Files changed**
- `src/components/admin/FilterSidebar.tsx` — refactor into sectioned/accordion layout; add a new field type `pipeline-cascade`.
- `src/pages/admin/AdminClients.tsx`
  - Replace the separate `client_type` and `pipeline_stage_id` filter fields with a single `pipeline_activity` field config.
  - Group `STATIC_FILTER_FIELDS` into named sections: `basics`, `status`, `engagement`, `tags`, `custom`.
  - Update the filter-matching block (around lines 530–545) to read `pipeline_activity = { client_type, stage_ids[], date: { preset, from, to } }` and match against `clients.pipeline_stage_dates`.
- No DB migration. No edge function changes. Custom field filters and tag filters keep their existing config.

**New filter value shape**
```ts
filters.pipeline_activity = {
  client_type: "cold",
  stage_ids: ["<uuid>", "<uuid>"],
  date: { preset: "last_7_days" }       // or { preset: "custom", from, to }
}
```

**Matching logic (per contact)**
1. If `client_type` set and `c.client_type !== client_type` → exclude.
2. If `stage_ids` set, compute `hits = stage_ids.filter(id => c.pipeline_stage_dates?.[id])`. If empty → exclude.
3. If `date` set, require at least one hit whose date falls in the resolved window. If `date` is "Any time" → step 2 alone is enough.

**Backwards compatibility**
- Old saved filters that used `client_type` or `pipeline_stage_id` keep working: on load we migrate them in-memory into the new `pipeline_activity` shape so the user sees them in the new UI.
- `useCrmListState` already persists `filters` as JSON, so no hook changes needed.

**Out of scope** (call out if you want them next)
- Filtering on "time *spent in* a stage" (would need stage-history rows, which we don't store).
- Filtering on stages across multiple lead types in one query (current scope is one lead type at a time, matching your example).
