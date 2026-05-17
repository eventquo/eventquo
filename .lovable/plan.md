
## Why the PDFs still look like the default

Two real problems, not one:

1. **The designer never drives the layout.** The itinerary generator only reads which *block types* exist in the canvas and uses them as on/off feature flags — the actual rendering still uses the hard‑coded built‑in HTML. The budget generator does respect `flowOrder` but only for the main body; the header, default fallback, and styles are still hard‑coded. Every per‑element prop you set (fonts, colors, padding, columns, table styles, table vs cards vs list, dividers, etc.) is ignored on the itinerary side and partially ignored on the budget side.
2. **There is no real “publish” concept.** The only thing a design can do today is be `is_default=true` for the org. Client portal, vendor portal, and the admin event view each guess: client/vendor pages never even pass a `designId`, they just call the function and hope the right default is picked. There is no way to say “publish this design as the Client Itinerary” vs “as the Vendor Itinerary.”

This plan fixes both.

## What we’re building

A **theme‑builder model**: each org designs PDF templates, then publishes each saved design to one or more *PDF targets*. Whenever any part of the app generates that PDF, it loads the design currently published to that target and renders it block‑by‑block from the canvas.

### PDF targets (first pass)

- `itinerary_admin` — Admin event view → full itinerary download
- `itinerary_client` — Client portal → trip PDF
- `itinerary_vendor` — Vendor portal + admin “vendor PDF” → filtered itinerary
- `budget_report` — Admin budget report sheet

### Publishing model

- **Global per org.** One published design per target per org. Changing the published design instantly changes what every event renders for that target. No per‑event overrides yet.

## Database changes

- New table `public.pdf_target_publications`:
  - `org_id`, `target` (enum/text constrained to the 4 values above), `design_id`, `design_kind` (`itinerary` | `budget`), `published_by`, `published_at`, `updated_at`.
  - Unique `(org_id, target)`.
  - RLS: org admins read/write their own row; super admins all.
- Backfill: for each org that has an `itinerary_designs.is_default = true`, publish that design to `itinerary_admin`, `itinerary_client`, `itinerary_vendor`. Same for `budget_report_designs` → `budget_report`.
- Keep `is_default` column intact as a fallback; new code reads the publication table first.

## Designer UI changes (`AdminItineraryDesigner`)

- Replace the single “Default for org” switch with a **Publish** menu in the top bar:
  - Multi‑select: “Publish this design to: ☐ Admin Itinerary, ☐ Client Itinerary, ☐ Vendor Itinerary” (itinerary kind) or just “Budget Report” (budget kind).
  - Saving writes to `pdf_target_publications` and shows toast “Published to N targets.”
- Each design card in `ItineraryDesignsSettings` / `BudgetReportDesignsSettings` shows pills for which targets it is currently published to (e.g. `Client • Vendor`). Replaces the lone ★ Default badge.
- Add a “Preview as: Admin / Client / Vendor” dropdown in the designer header that opens the live PDF in a new tab using the current design.

## Edge function rewrite (the real fix to “still default”)

### `generate-itinerary-pdf`

Accept `audience` as before (`admin` | `client` | `vendor`). Resolve the design in this order:
1. Explicit `designId` arg (admin “try this template” preview).
2. `pdf_target_publications` row for `(org_id, "itinerary_" + audience)`.
3. Legacy `is_default = true` fallback.
4. Built‑in starter layout (only if the org truly has nothing).

Then **render from the canvas**, not from the hard‑coded template:

- Build the page HTML by iterating `template.elements` sorted by `z` for static elements (header, logo, event_title, event_date, sunset_time, page_numbers, rich_text, image, rect, circle, line) using their saved geometry (`x/y/w/h`), and `flowOrder` for variable blocks (`itinerary_list`, `contacts_vendors`, `contacts_party`, `floor_planner`, `planner_details`, `internal_notes`).
- Each block type gets a `renderItineraryList(props)`, `renderContactsVendors(props)` etc. that uses the canvas `props` (fonts, colors, table vs list vs timeline, table header bg/color, stripe, card radius, accent color, columns, fields toggles, etc.) instead of the current hard‑coded `.timeline-row`, `.vendor-pill`, `.date-header` CSS.
- Audience filtering (internal notes hidden for client/vendor, vendor‑filtered events) stays, but is applied to the data passed into the renderers.

### `generate-budget-report-pdf`

- Same resolution order, target `budget_report`.
- Extend the existing render path to also render the **header/title block from the canvas** (logo, event_title, event_date, rich_text, shapes) instead of the hard‑coded gold border. The four flow renderers already respect `props`; keep those but route through the new resolver and remove the silent “default layout” unless no design is published.

## Frontend call‑site changes

- `ClientTripDetail.downloadPdf`: invoke with `{ tripId, audience: "client" }` (no `designId`).
- `VendorEventDetail` PDF button: invoke with `{ tripId, audience: "vendor", vendorId }`.
- `ItineraryBlocksSection` admin download: keep the optional “try a template” design picker, but default `audience` to `admin` and let the function resolve the published design when no explicit pick is made.
- `EventBudgetReport`: same pattern — picker remains for ad‑hoc previews, default resolution uses the published `budget_report` design.

## Out of scope (call out to the user)

- Per‑event design overrides.
- True paginated PDF binary output (we continue to return HTML the browser prints — the existing flow).
- A new Industry preset catalog. We migrate any existing designs as‑is.

## Validation

- After migration, open each: Admin event → Itinerary PDF, Client portal → PDF, Vendor portal → PDF, Admin → Budget report. Confirm each reflects the *published* design’s colors, fonts, block ordering, and per‑block style props rather than the old default.
- Change a published design (e.g. swap the line‑items block from table to cards, change accent color) and re‑download from all four surfaces to confirm the change propagates.
