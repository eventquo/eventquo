## CoachQuo — new system QuoMode

Add a new system persona preset for coaching businesses (life, business, executive, wellness coaches). Coaches primarily run recurring 1:1 sessions with clients, track goals/action items, send intake forms, and bill for packages — so this mode leans on Contacts, Appointments, To-Dos, Forms, and Accounting, and strips out event-heavy surfaces (guests, floor plans, vendors, staff, rentals).

### Persona config

- **Name:** CoachQuo
- **Description:** "Coaching workflow for 1:1 sessions, client action items, intake forms, and packages."
- **Icon:** `graduation-cap` (Lucide) — swap easily if you prefer `target`, `compass`, or `sparkles`.
- **Color:** `#10b981` (emerald) — visually distinct from existing presets (pink, purple, blue, amber, red, lavender).
- **Enabled modules:** `events`, `todos`, `appointments`, `task_flows`
  - `events` stays so each "coaching engagement / program" can live as a trip with its own tab set.
  - Vendors, staff, expenses, rentals are off by default.
- **Enabled event tabs:** `details`, `todos`, `itinerary`
  - `itinerary` doubles as the session plan / program outline.
  - Guests, floorplans, approvals, gallery, etc. hidden.
- **Sidebar:** `dashboard`, `todos`, `conversations`, `clients`, `appointments`, `task_flows`, `forms`, `payments`
- **Hidden event cards:** `event_budget`, `event_vendors` (coaches rarely need per-event budgets/vendors).

### Where it plugs in

Persona presets are data-driven via `persona_presets` (system rows are shown to every org through `useOrgPersona`). One insert in a new migration makes it appear automatically in:
- `AdminSettings` → Persona/QuoMode picker
- `AccountWizard` (persona step)
- Super Admin persona presets list
- Trip brand tagging (business tier left-border indicator)

No frontend code changes required — the label lists (`ALL_EVENT_TABS`, `ALL_SIDEBAR_ITEMS`) already cover every key used above.

### Technical steps

1. Migration: `INSERT INTO public.persona_presets (name, description, icon, color, enabled_modules, enabled_event_tabs, sidebar_config, hidden_event_cards, is_system, is_hidden) VALUES ('CoachQuo', …, true, false);`
2. Verify it renders in `/admin/settings` → QuoMode and can be selected as primary or added as an extra brand on the Business plan.

### Open choice

If you'd rather CoachQuo drop the `events` module entirely (pure CRM-style with just Contacts + Appointments + To-Dos + Forms + Payments, similar to Paradigm but non-hidden), say the word and I'll swap that in before writing the migration.
