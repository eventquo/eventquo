## Goal

In `EventFilesStorage` (admin Event → Files tab), when an admin toggles any file's client visibility, surface a **"Notify Clients of New Files"** button. Clicking it opens a recipient picker dialog (event contacts), then sends a branded email linking them to the client portal Files page.

## UX

1. Admin toggles one or more "visible to client" switches in the Files tab.
2. As soon as the first toggle of the session happens, a button appears in the Files header (next to Sort/View toggle):
   - Label: **"Notify Clients of New Files"**
   - Style: gold accent (matches brand), with a small dot/badge indicating unsent changes.
3. Click → Dialog:
   - Title: "Notify clients of new files"
   - List of contacts linked to the event (primary contact pre-checked, others unchecked) with name + email.
   - Optional message textarea ("Add a personal note — optional").
   - Shows count of newly-visible files since the button appeared.
   - Buttons: Cancel / Send.
4. On Send → calls edge function → toast success → button hides until next toggle.

## Technical

### Frontend — `src/components/admin/EventFilesStorage.tsx`
- Add local state:
  - `hasPendingNotify: boolean` — flips true on any `toggleVisibility` call (only when `next === true`, per user's "Whenever any toggle changes" but we focus on newly-visible files for the email body).
  - `recentlyShownFiles: Array<{id, name}>` — accumulates files toggled to visible during the session; cleared after send.
- Wrap existing `onCheckedChange` handlers to also update these.
- Render button conditionally in the toolbar (line ~586 area where Sort/View live).
- New `NotifyClientsDialog` component (inline or co-located):
  - Fetches event contacts: primary client from `trips.client_id` + any rows in `trip_clients` joined to `clients`. Uses existing pattern already in the file/page.
  - Pre-checks primary contact only.
  - Calls `supabase.functions.invoke('notify-client-files', { body: { tripId, recipientIds, note, fileNames } })`.

### Backend — new edge function `supabase/functions/notify-client-files/index.ts`
- `verify_jwt = false` with manual RBAC (per project Core rule).
- Validates caller is an admin of the trip's org.
- Loads event/org branding (`organizations.name`, `logo_url`, `brand_color`).
- Loads selected client emails (filter by `trip.org_id` for safety).
- Looks up newly-visible file names from `file_visibility` where `is_client_visible = true` and updated within last hour OR uses the `fileNames` array sent from the client.
- Sends one email per recipient via Resend (already configured) using a branded HTML shell consistent with `_shared/system-email.ts` template:
  - Subject: `New files available for {event_name}`
  - Body: greeting, optional admin note, list of file names (max 10, "+N more"), CTA button → client portal Files URL (`{APP_URL}/client/{trip_id}/files` — confirm exact route from `ClientLayout`).
- Logs to `email_send_log` with `template_name = 'notify-client-files'`.
- Respects `organizations.automated_emails_paused` via `isOrgAutomatedEmailsPaused` helper.

### No DB schema changes required
`file_visibility` already tracks per-file visibility with `updated_at`. No new tables needed.

## Out of scope
- Contact Files tab (user said Event Files only).
- In-app notifications.
- Tracking which files were already notified about (user accepted simple session-based approach).
