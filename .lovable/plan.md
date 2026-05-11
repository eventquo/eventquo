## Goal
Drop the legacy "+1" column from the Guest List (groups already cover it), let the main contact fill in or add/remove group members on the public RSVP page, and support importing groups via CSV using indented rows.

## 1. Guest List Manager (`GuestListSection.tsx`)
- Remove the entire "+1 Allowed" toggle column from the table and its badge.
- Remove the "+1: name" subtext shown under the guest name.
- Remove the "Plus One" preset from the form's category dropdown (keep "Group / Plus Ones" editor — that's the new model).
- Drop the per-row `plus_one_allowed` toggle handler. Keep `party_members` editor as-is.
- Add a small column (or icon next to the name) showing party size, e.g. "Party of 4" with a tooltip listing names. (Already exists — just keep, since the +1 column is gone.)

## 2. Public RSVP page (`RsvpPortal.tsx`)
Replace the current single "+1 name" field with a Group Members editor available when `party_size > 1` OR when the planner enabled it.

Behavior matches the chosen "Fill in names + add/remove" option:
- Show the planner-set members as editable name + category rows (placeholders like "Guest" or "Child" stay until renamed).
- Allow removing a member (down to 1, the primary).
- Allow adding new members up to a `max_party_size` set by the planner (new optional column on `event_guests`, defaulting to the larger of `party_size` or 1; if null, treat as locked = no adding).
- On save, write the full edited array back into `event_guests.party_members` and update `party_size`.

DB:
- Add `max_party_size INT NULL` to `event_guests`.
- Extend `rsvp_update` SQL function to accept `party_members` and `party_size` in the `_updates` jsonb (clamped to `max_party_size` if set).
- Retire the `plus_one_*` RPC paths from the RSVP UI (functions stay in DB for backward compatibility, just unused by the new flow).

Planner side:
- In the Add/Edit Guest dialog, add a "Max group size" number input next to the Group editor so the planner controls how many the main contact can grow to.

## 3. CSV Import — Indented rows
Update `handleCsvImport` to parse two row types:
- Primary row: `Name, Email, Category, Notes` (current format).
- Member row: starts with `+`, `-`, or a leading tab/space → attached to the most recent primary as a `party_members` entry. Format: `+ Name, Category` (Category optional, defaults to primary's category or "General").

Any member rows that appear before a primary are skipped with a warning toast.

After parsing, insert one row per primary with the assembled `party_members` array and computed `party_size = 1 + members.length`.

Update the dialog's helper text and placeholder to show the new format, e.g.:
```text
Name, Email, Category, Notes
Chris Stewart, chris@email.com, Family, Allergies: peanuts
+ Sarah Stewart, Family
+ Kid 1, Child
+ Kid 2, Child
Jane Doe, jane@email.com, VIP
```

## Technical notes
- Migration: `ALTER TABLE public.event_guests ADD COLUMN max_party_size INT;` plus the updated `rsvp_update` function.
- Types regen will pick up the new column automatically.
- No changes needed to `event_guests` RLS — already org-scoped.
- Memory: existing Guest List memory still applies; will note that "+1" column is removed and groups are the canonical model.

## Out of scope
- Migrating existing rows where `plus_one_name` is set into `party_members` (we'll leave legacy data untouched; planner can edit if needed).
- Seating planner changes — it already reads `party_size`.
