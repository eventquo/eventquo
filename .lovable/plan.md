## Tailor Event Tabs for CoachQuo

Right now CoachQuo events show only three tabs: **Event Details**, **To-Dos**, and **Day Planner** (itinerary). That's too generic. For a coaching engagement, the tabs should reflect the flow of a coaching program — intake, sessions, action items, and shared resources.

### Proposed CoachQuo event tab set (in order)

1. **Program Details** — the existing `details` tab (unchanged, just relabeled contextually).
2. **Discovery / Intake** — the existing `discovery` tab, used as the client's intake and goals capture.
3. **Sessions** — the existing `sessions` tab, listing scheduled 1:1 coaching sessions.
4. **Day Planner** — the existing `itinerary` tab, for the program roadmap / week-by-week plan.
5. **Action Items** — the existing `todos` tab, relabeled contextually to feel like coaching homework.
6. **Client Approvals** — the existing `approvals` tab, for signing off on program deliverables (only when the Design Review add-on is on — same rule as today).
7. **Files** — the existing `cloud_files` tab, for worksheets/resources (only when a storage connection is enabled — same rule as today).

Hidden by default (already the case): Budget, Vendors, Guest List, Floor Plans, Shot List, Gallery, Music, Cues, etc.

### How this is implemented

- Update the **CoachQuo persona preset** so `enabled_event_tabs` includes: `details`, `discovery`, `sessions`, `itinerary`, `todos`, `approvals`, `cloud_files`.
- Add a **CoachQuo-specific tab order** in `AdminTripDetail.tsx` (same pattern already used for PhotoQuo / BoothQuo / VibeQuo / AlterQuo) so the tabs render in the order above and any non-coaching tabs are filtered out.
- Optionally relabel `todos` → **Action Items** and `itinerary` → **Program Plan** when the active brand is CoachQuo (same conditional-label pattern used today for BoothQuo's "Schedule").

### Technical notes

- Preset change is a small SQL update to the `persona_presets` row where `name = 'CoachQuo'`.
- Tab order + conditional labels are UI-only edits inside the `allTabs` block in `src/pages/admin/AdminTripDetail.tsx`.
- No changes to sidebar, modules, or hidden cards — those already fit a coaching business.

### Open question

Do you want me to also relabel **To-Dos → Action Items** and **Day Planner → Program Plan** for CoachQuo, or keep the standard labels? (I'll default to relabeling unless you say otherwise.)
