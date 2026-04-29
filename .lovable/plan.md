
## Two focused fixes

### 1. Make `{{tokens}}` clearly visible in the agreement template editor

**Problem:** When an admin inserts a token like `{{event_name}}` from the toolbar, it lands in the TipTap editor as plain text with the muted prose color, so it's nearly invisible against the page background.

**Fix:** Decorate `{{...}}` tokens (and the existing `[[...]]` manual placeholders) inside the editor with a high-contrast pill so the admin can clearly see what they've inserted.

In `src/components/admin/RichTextEditor.tsx`:
- Add a TipTap `Decoration`-based ProseMirror plugin (or simpler: a CSS-based highlighter using a regex match) that scans every text node and wraps `{{name}}` and `[[name]]` matches in a styled `<span>`.
  - `{{...}}` pill: indigo bg (`#eef2ff`), indigo-700 text (`#4338ca`), monospace, 11px, 600 weight, 2px/6px padding, 4px radius.
  - `[[...]]` pill: amber bg (`#fef3c7`), amber-800 text (`#92400e`), dashed amber-500 border, italic — same readable contrast.
- Apply identical pill styling to the live preview HTML in:
  - `CreateBookingLinkDialog.tsx` (`replaceManualTags` — already styled, but extend to also pill-up unreplaced `{{tokens}}`).
  - `AgreementTemplatesSettings.tsx` editor surface (already uses `RichTextEditor`, so the change above covers it).

### 2. Render the missing tokens on the public booking page

**Problem:** The admin preview (`CreateBookingLinkDialog.resolveAgreementBody`) replaces `{{client_first_name}}`, `{{client_last_name}}`, `{{client_email}}`, `{{client_phone}}`. The public wizard's `replaceAllTokens` in `src/pages/BookingWizard.tsx` does NOT — and the `lookup-booking` edge function never returns the client record. So tokens that look fine in the builder render as raw `{{client_first_name}}` for the actual signer.

**Fix — backend:**
In `supabase/functions/lookup-booking/index.ts` default lookup path:
- After fetching the trip, also fetch the primary client: `clients.select('first_name, last_name, email, phone').eq('id', trip.client_id)`.
- Return it as `results.client`.

**Fix — frontend:**
In `src/pages/BookingWizard.tsx`:
- Add `client` state and store `data.client` from the lookup response.
- Extend `replaceAllTokens` to accept `client` and replace:
  - `{{client_first_name}}`, `{{client_last_name}}`, `{{client_email}}`, `{{client_phone}}`
- Add the same date formatter the admin preview uses for `event_start_date` / `event_end_date` so the public output matches the builder preview character-for-character (currently both use `MMMM d, yyyy` — confirm parity, and add the `event_destination`/`destination` aliases consistently).
- Pass the new `client` arg from every `replaceAllTokens(...)` call site.

### Files

Edited:
- `src/components/admin/RichTextEditor.tsx` — token-pill decoration plugin + supporting CSS.
- `src/components/admin/CreateBookingLinkDialog.tsx` — wrap unreplaced `{{tokens}}` in the same pill in the live preview.
- `src/pages/BookingWizard.tsx` — pull and use `client` data, extend token replacement.
- `supabase/functions/lookup-booking/index.ts` — return client record on default lookup.

No DB migration, no new files.
