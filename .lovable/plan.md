

## Goal

Replace today's blind "type the labels yourself" mapping with a **detect-then-map** workflow. The user clicks **Start Sync**, sends one real form notification from their external form, EventQuo captures the field labels automatically, and then the user just picks which EventQuo contact field each detected label belongs to.

## How it will work (user flow)

1. On the **Use Your Own Form** tab, the user sees their unique inbound email plus a new primary button: **Start Sync**.
2. Clicking **Start Sync** opens a step-by-step panel:
   - **Step 1 — Send a sample.** Shows the inbound email + "Copy" + a clear instruction: *"Submit your form once (or forward one notification email) so we can detect the labels."*
   - **Step 2 — Listening…** A live "Waiting for sample…" state polls every few seconds. As soon as a payload arrives for that org, the labels are extracted and shown.
   - **Step 3 — Map detected fields.** Each detected label is shown as a row with the raw value sample on the left, and a dropdown on the right to pick the matching EventQuo field (First Name, Last Name, Email, Phone, Event Date, Event Type, Company, Location, Notes, or **Ignore**). Auto-suggestions are pre-selected when the label looks obvious (e.g. `email` → Email).
   - **Step 4 — Save mapping.** Saves all rows into `field_mappings`. Future submissions are then parsed and turned into contacts automatically.
3. The existing manual "Add a mapping" UI stays as an advanced/fallback option, collapsed by default.
4. After saving, the page shows the mapped fields as the main view, with an **"Add another sync / re-detect"** button to repeat the wizard if their form changes.

## What gets built

### Backend

1. **New table `pending_form_samples`** to hold the raw labels detected from a sample submission while the user maps them.
   - `id`, `org_id`, `raw_data jsonb` (label → sample value), `status` (`pending` | `mapped` | `discarded`), `created_at`.
   - RLS: org admins can view/update their own rows; service role inserts.
2. **Update `inbound-email` edge function**: when a payload arrives and the org has **zero** field mappings *or* the org has an active "listening" pending sample row, store the parsed `Label: Value` pairs into `pending_form_samples` instead of (or in addition to) trying to create a contact. Always still 200-OK so the external provider doesn't retry.
3. **New edge function `start-form-sync`** (admin-only, JWT verified): creates/refreshes a "listening" pending sample row for the current org so the inbound function knows to capture the next email as a sample.
4. **New edge function `apply-field-mapping`** (admin-only): takes the user's mapping decisions, upserts rows into `field_mappings`, marks the pending sample as `mapped`. Optionally backfills a contact from that sample if the user wants.

### Frontend (`src/components/admin/forms/UseYourOwnForm.tsx`)

1. Add a prominent **Start Sync** button next to the inbound email (rename existing manual section to "Manual mapping (advanced)" and collapse it).
2. New `StartSyncWizard` component (modal or inline panel) with the 4 steps above.
   - Polls `pending_form_samples` (or uses Supabase Realtime on that table) for the org, filtered to `status='pending'` created after the wizard opened.
   - Shows detected labels with sample values in a clean two-column "external label → EventQuo field" grid, with smart auto-match (`first_name`/`firstname`/`first name` → First Name, etc.).
   - Includes **Skip / Ignore** option per row.
3. After save: success state with the resulting mapping list, and a link to test by sending another submission.
4. Inline confirmation that the next real submission will now create a contact automatically.

### Layout

```text
┌─────────────────────────────────────────────────────────┐
│  📬  Your inbound lead address                          │
│  abc123@leads.eventquo.com   [Copy]   [▶ Start Sync]   │
├─────────────────────────────────────────────────────────┤
│  Mapped fields (active)                                 │
│  • First_Name → First Name   [edit]                     │
│  • email      → Email        [edit]                     │
│  • Phone      → Phone        [edit]                     │
├─────────────────────────────────────────────────────────┤
│  ⚙ Manual mapping (advanced)        [collapsed]         │
└─────────────────────────────────────────────────────────┘

Start Sync wizard:
 1. Send a sample  →  2. Listening…  →  3. Map fields  →  4. Done
```

## Edge cases handled

- Sample never arrives: wizard offers "Cancel" and a tip about checking the recipient address.
- Multiple samples arrive: most recent one wins, older ones are auto-discarded.
- User re-runs Start Sync later: existing mappings are preserved, new labels are appended, conflicts are highlighted.
- During the listening window, real submissions are stored as samples (no contact created yet) so the user isn't surprised by a half-mapped contact; once mapping is saved, normal contact creation resumes.

## Files touched

- New: `supabase/functions/start-form-sync/index.ts`
- New: `supabase/functions/apply-field-mapping/index.ts`
- New migration: `pending_form_samples` table + RLS
- Edited: `supabase/functions/inbound-email/index.ts` (sample-capture branch)
- Edited: `src/components/admin/forms/UseYourOwnForm.tsx` (Start Sync button + collapsed manual section)
- New: `src/components/admin/forms/StartSyncWizard.tsx`

