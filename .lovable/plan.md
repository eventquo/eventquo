# AlterQuo — Officiant QuoMode

A new system persona alongside PlannerQuo, PhotoQuo, VibeQuo, BoothQuo, focused on the officiant's micro-workflow: discovery, scripting, vows, license tracking, cue sheet, rehearsal blocking, and script sign-off.

## 1. Persona preset

Insert a new row into `persona_presets` (system, visible):

- **name:** AlterQuo
- **description:** Officiant workflow for discovery, script writing, vows, license tracking, and ceremony cues.
- **icon:** `book-heart` (Lucide `BookHeart`)
- **color:** `#8b5cf6` (violet — distinct from existing presets)
- **enabled_modules:** `events, todos, appointments, task_flows`
- **enabled_event_tabs:** `details, discovery, script, vow_vault, license, cue_sheet, rehearsal, script_approval`
- **sidebar_config:** `dashboard, todos, conversations, clients, events, task_flows, forms, payments, appointments`
- **hidden_event_cards:** `event_budget, event_vendors`

Also register the 7 new tab keys in `src/hooks/useOrgPersona.ts` (`ALL_EVENT_TABS`) so the persona editor can toggle them.

## 2. New event tabs

Wire each into `src/pages/admin/AdminTripDetail.tsx` (tabs array + active-tab union + rendered section), and add an `officiantOrder = ["details","discovery","script","cue_sheet","vow_vault","license","rehearsal","script_approval"]` ordering for AlterQuo.

| Tab key | Label | Icon | Component |
|---|---|---|---|
| `discovery` | Discovery | `Sparkles` | `OfficiantDiscoverySection` |
| `script` | Script | `FileText` | `CeremonyScriptSection` (rich-text + Presentation Mode route) |
| `vow_vault` | Vow Vault | `Lock` | `VowVaultSection` |
| `license` | License | `Stamp` | `MarriageLicenseSection` |
| `cue_sheet` | Cue Sheet | `ListOrdered` | `CeremonyCueSheetSection` |
| `rehearsal` | Rehearsal | `Users` | `RehearsalBlockingSection` |
| `script_approval` | Script Sign-Off | `CheckCircle2` | `ScriptApprovalSection` |

All sections live under `src/components/admin/officiant/`. First pass renders functional UI backed by the new tables below; Presentation Mode is a separate route `/officiant/script/:tripId` with a high-contrast, wake-locked, full-screen reader.

## 3. Database

One migration creating these tables (all with `org_id`, RLS scoped via `get_user_org_id()` / `client_has_trip_access()`, GRANTs to authenticated + service_role, `updated_at` trigger):

- `officiant_discovery_responses` — `trip_id`, `partner` (`couple|partner_a|partner_b`), `question`, `answer`, `submitted_at`. Companion sharable form lives in existing `forms`/`form_submissions` — discovery section reads from both.
- `ceremony_scripts` — `trip_id` (unique), `content_html`, `content_text`, `last_edited_by`, `version`. Plus `ceremony_script_revisions` for history.
- `vow_submissions` — `trip_id`, `partner_label`, `submission_token` (uuid), `vow_text`, `submitted_at`, `viewed_by_officiant_at`. RLS hides one partner's row from the other; admin can read both. Public RPC `submit_vow(_token, _text)` and `get_vow_submission_status(_trip_id)` (returns booleans only, no text to client portal).
- `marriage_license_checklists` — `trip_id` (unique), JSON columns for items: `obtained`, `obtained_date`, `bringer_name`, `witness_1_name`, `witness_2_name`, `mailed_back_date`, `registry_office`, `notes`.
- `ceremony_cue_sheet_items` — `trip_id`, `sort_order`, `time_offset_seconds`, `title`, `cue_type` (`processional|reading|music|vow|ring|pronouncement|recessional|other`), `notes`, `assigned_to`.
- `rehearsal_notes` — `trip_id` (unique), `processional_order` (jsonb array), `seating_notes`, `handoffs` (jsonb), `general_notes`.
- `script_approvals` — `trip_id`, `client_id`, `approval_token`, `script_snapshot_html`, `approved_at`, `approved_by_name`, `decline_reason`. Public RPC `approve_script(_token, _name)`.

Client portal extension: a new section "Ceremony" appears for AlterQuo orgs so the couple can complete discovery forms, submit vows, and sign off the script. This reuses `ClientLayout` patterns.

## 4. Presentation Mode

Route `/officiant/script/:tripId` (admin-only): renders `ceremony_scripts.content_html` in a large-type, dark-on-cream reader with:
- Wake Lock API to prevent sleep
- Tap-to-scroll + arrow-key paging
- No app chrome, exit button top-left
- Optional teleprompter auto-scroll slider

## 5. UI plumbing

- `PRESET_ICONS` in `PersonaSettings.tsx` and `BrandStrip.tsx`: map `book-heart` → `BookHeart`.
- `useOrgPersona.ALL_EVENT_TABS`: append the 7 new tabs with labels above.
- `AdminTripDetail.tsx`: extend `activeTab` union, tab list, ordering map, and rendered sections.
- Client portal sidebar: conditionally surface "Ceremony" entry when org is on AlterQuo (or has it as an additional brand) and the trip has officiant tabs enabled.

## Technical notes

- All new tables follow the project's strict `org_id` multi-tenancy and `SECURITY DEFINER` helpers; vow submission and script approval use token-scoped RPCs so the couple never authenticates with elevated rights.
- Migration order: create tables + GRANTs + RLS + policies + triggers, then insert the persona row in the same migration.
- No changes to existing presets, modules, or sidebar behavior — AlterQuo is purely additive.

## Open questions

1. Should AlterQuo include `expenses` and `staff` modules? Default above turns them off to keep the dashboard focused.
2. For the Vow Vault, should each partner submit via a unique tokenized link emailed by the officiant, or a single shared link with a partner picker? Plan above assumes per-partner tokens.
3. Should the Cue Sheet sync into the existing Day Planner / `itinerary_blocks` for the ceremony block, or stay standalone? Plan above keeps it standalone; sync can be a follow-up.
