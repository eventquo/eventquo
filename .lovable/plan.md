# Itinerary Builder Overhaul

This is a large, multi-area expansion of the existing Events → Itinerary feature (today: `ItineraryBlocksSection.tsx` ~2.4k lines + `AdminFloorPlan.tsx`). Because of the scope, I'll deliver in **5 phases** so each ships testable and you can re-prioritize between phases.

---

## Phase 1 — New Itinerary Creation Methods

A new "Create Itinerary" modal with 3 tabs:

1. **From Previous Timeline** — picker listing the org's past trips with itinerary blocks; copies blocks/events to current event (offset to new event date).
2. **From Template** — selector for **Saved templates** (org-scoped) and **Industry templates** (curated, super-admin managed). New `itinerary_templates` table (org_id nullable for industry-wide).
3. **Genius (AI)** — wizard that:
   - Pulls answers from the event's booking form responses
   - Asks: religious/cultural traditions, first-look (yes/no), anchor times (ceremony, reception start, end)
   - Pulls attached vendors as participants
   - Calls a new `generate-itinerary` edge function (Lovable AI, `google/gemini-3-flash-preview`, structured tool-call output) to produce ordered blocks/events around the anchor times
   - Drag-and-drop review screen before saving
   - Optional: send a Client Portal form to gather missing details

---

## Phase 2 — Itinerary Editing Upgrades

- **Rich text editor** on block notes/details (reuse existing `RichTextEditor`, add table extension).
- **Time-shift control** on each event: `+/-` minutes with a dropdown — *Single (default) / All after / All before*.
- **PDF download options** dialog:
  - Audience preset: **Vendor-specific** (filter to that vendor's events), **Admin** (everything incl. internal notes), **Full client timeline**
  - Time format (12/24h)
  - Toggles: show internal notes, show section/block headers, show locked items
- **Status** field on itinerary: *Drafting / Pending / Confirmed* (badge in list).

---

## Phase 3 — Client Portal Collaboration

- New `ClientItinerary.tsx` page in client portal:
  - View timeline with per-event **visibility** and **lock** flags respected
  - Allow edits on unlocked events (rich text + time)
  - **Comments per event** (`itinerary_event_comments` table, realtime)
- Admin side gets matching toggles per event: `client_visible`, `client_editable`, plus a comment thread panel.
- **Activity tracking**: log who edited what + time spent (simple session timer per editor).
- Instant notifications to planner on client edits (in-app + email via existing alert system).

---

## Phase 4 — Automated Reminders

- New `itinerary_reminders` table linked to a block/event with: channel (email/SMS), recipients (vendor/client/staff/custom), offset (e.g. -24h, -1h), template.
- Worker edge function `send-itinerary-reminders` invoked by an existing pg_cron schedule; sends via Resend (email) or Twilio connector (SMS).
- UI: "Reminders" tab on each event with rule builder.

---

## Phase 5 — Design Builder & Settings

A new **PDF Design Builder** (separate canvas like Floor Planner / Email Builder):

- 8.5×11 drag-and-drop canvas (react-dnd already present)
- 3 prebuilt templates seeded
- Block palette:
  - **Header / Logo / Event title / Event date** (toggleable)
  - **Itinerary list** (start time required, end optional, details, attachments, internal notes, tags; custom date display + style)
  - **Contacts** — vendor fields (name, contact, email, phone, social, address) + wedding party fields (name, role, email, phone)
  - **Floor planner** (attach plans/seating)
  - **Internal notes / Page numbers / Image (border + radius) / Rich text / Planner details**
- Event detail toggles: ceremony loc, reception loc, start, end, **sunset time** (AI/SunriseSunset API based on date+location, with sun icon)
- Saved as `itinerary_designs` (org-scoped + super-admin "industry" presets).
- Download workflow: pick template → pick segment (audience) → pick visible blocks → render PDF (server-side via existing PDF route or `pdf-lib` in edge fn).

---

## Database Changes (summary)

New tables, all org-scoped + RLS via `get_user_org_id()`:
- `itinerary_templates` (org_id nullable for industry, name, payload jsonb)
- `itinerary_designs` (org_id nullable, name, canvas jsonb, is_default)
- `itinerary_reminders` (block_id/event_id, channel, offset_minutes, recipients jsonb, template)
- `itinerary_event_comments` (event_id, author_id, body, created_at)
- `itinerary_activity` (event_id, user_id, action, payload, ms_spent)

New columns on `itinerary_blocks` / `block_events`:
- `client_visible boolean default true`
- `client_editable boolean default false`
- `internal_notes text`
- `tags text[]`
- `status text` on itinerary parent

Edge functions: `generate-itinerary`, `send-itinerary-reminders`, `render-itinerary-pdf`, `get-sunset-time`.

---

## Open Question

I'd like to start with **Phase 1 (Creation Methods incl. Genius AI)** since it's the foundation. Want me to proceed in that order, or should I reshuffle? Also confirm: **SMS reminders via your existing Twilio connector** (already configured) — yes?
