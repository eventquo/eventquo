
## Booking Wizard + Agreement Overhaul

### 1. Reorder wizard steps (admin builder & public wizard)

**Admin builder** (`src/components/admin/CreateBookingLinkDialog.tsx`):
- Reorder `STEPS` to: **Invoice → Form → Agreement → Signers → Review**.
- Move payment-term selection out of its own step and embed it inside the Invoice step (Payment Terms select + summary card sit above the invoice line items, since deposit/balance amounts depend on the invoice total). Drop the standalone `payment` step.
- Skip the Form step if no form is attached and skip Signers if no agreement is selected (already supported — extend the same filtering).

**Public wizard** (`src/pages/BookingWizard.tsx`):
- Reorder `steps`: **Event Details → Invoice → Form → Agreement → Pay → Complete**. Each remains conditional on the booking link config.

### 2. eTransfer notification email

When the public client picks **eTransfer** and submits the wizard:
- The `complete` action in `supabase/functions/lookup-booking/index.ts` already records `payment_method` + `etransfer_date`. Add: when `payment_method === "etransfer"`, send a system email to the org owner / planner using the existing `sendSystemEmail` helper with a new `email_key`: **`etransfer_anticipated`**.
- Subject: `Anticipate eTransfer payment from {{client_name}}`
- Body tokens: `client_name`, `event_name`, `etransfer_date`, `amount`, `event_link`.
- Insert a row into `system_email_definitions` (default global template) via migration so the helper can resolve it. Recipient = org owner email (looked up from `organizations.owner_id` → `profiles.email`).

### 3. Drawn signatures (DocuSign-style)

- Create `src/components/SignaturePad.tsx`: HTML5 canvas with mouse + touch + pointer support, "Clear" + "Adopt" buttons, exports the strokes as a `data:image/png;base64,...` PNG via `canvas.toDataURL("image/png")`.
- In the public wizard's Agreement step, replace the typed-name `Input` per signer with a `SignaturePad`. The signer's printed name is auto-filled from the signer record (read-only label); the drawn PNG is what gets stored.
- In `agreements.signature_data` we now store the base64 PNG (column already `text`, no schema change). `signature_method` becomes `"drawn"`.
- The signed agreement preview (and any future PDF) renders the PNG inline via `<img src={signature_data} />`.

### 4. Sequential signer order

**Schema** (migration):
- Change the shape of `booking_links.signers` JSON from a flat array to an ordered array of objects: `[{ id, name, email, order, status: "pending"|"sent"|"signed", signed_at, signature_data, signer_token }]`. `signer_token` is a per-signer hex token used in their personal sign URL.
- Add `signing_state` text column to `booking_links` (`pending`, `signing`, `complete`, `awaiting_planner`, `fully_signed`) with default `pending`.

**Admin builder UI** — Signers step:
- Render selected signers in a vertical list with up/down arrows to reorder.
- Display "Signer 1 (fills out everything) · Signer 2 (signs only) · …"
- On generate, persist `signers` with `order` field and a generated `signer_token` per signer.

**Public flow**:
- The existing `/book/:token` link is the **Signer 1 link** (for the first signer). After they complete the full wizard and sign, the `complete` action in `lookup-booking`:
  1. Marks signer 1 as `signed` with their PNG + IP.
  2. Looks at the next signer in order. If one exists, sends them an email via new system email key **`agreement_your_turn`** containing a personal link `/book/:token?signer=<signer_token>`.
- New URL param `?signer=<token>` in `BookingWizard.tsx`: when present, the wizard hides Invoice / Form / Pay steps and only shows **Event Details → Agreement → Done**. The signer can only sign their own row (looked up by matching `signer_token` in the `signers` array).
- After every signer signs, the agreement record is created (or updated) and `signing_state` flips to `awaiting_planner`. The planner receives email **`agreement_awaiting_approval`**.

### 5. Legal binding metadata

For every signature event, capture and store on each signer entry inside `booking_links.signers`:
- `signed_at` (ISO timestamp, server-generated)
- `signer_ip` (from `req.headers.get("x-forwarded-for")` in `lookup-booking`)
- `signer_user_agent` (from `req.headers.get("user-agent")`)
- `consent_text` (the exact disclosure text the user agreed to)
- `signature_data` (PNG)

Add a checkbox above the SignaturePad with the legal disclosure text:

> "By drawing my signature and clicking **Adopt and Sign**, I agree that this electronic signature is the legal equivalent of my handwritten signature on this agreement, in accordance with the U.S. ESIGN Act and Canada's PIPEDA. I am the named signer and intend to be bound by this agreement."

The "Sign" button is disabled until the checkbox is checked. The full audit (IP, UA, timestamp, consent) is also rolled up into the final `agreements` row JSON via two new columns (migration): `audit_trail jsonb` and `is_planner_approved boolean default false`, plus `planner_signed_at`, `planner_signature_data`, `planner_signer_id` (uuid → profiles).

### 6. Planner counter-signature workflow

**Database** (migration):
- Add `agreements.audit_trail jsonb default '[]'::jsonb`
- Add `agreements.is_planner_approved boolean default false`
- Add `agreements.planner_signed_at timestamptz`
- Add `agreements.planner_signature_data text`
- Add `agreements.planner_signer_id uuid` (references `profiles.id`)
- Update existing RLS so admins of the org can `UPDATE` their own org's agreements (already allowed by `Admins manage org agreements`).

**Admin UI** — new page `src/pages/admin/AdminAgreements.tsx`:
- Tabs: **Pending Your Signature** (where `status='signed' AND is_planner_approved=false`), **Fully Executed**, **Drafts/Sent**.
- Each row: trip name, client, signed-on date, "Review & Sign" button.
- "Review & Sign" opens a drawer showing the full agreement body, the audit trail (each signer's name, email, IP, UA, timestamp, drawn signature image), and a `SignaturePad` for the planner. Same legal disclosure checkbox is required.
- On submit, store `planner_signature_data`, `planner_signed_at`, `planner_signer_id = auth.uid()`, set `is_planner_approved=true`, append a planner entry to `audit_trail`.
- Add route `/admin/agreements` and a sidebar link in `AdminLayout.tsx` with a numeric badge of `pending_planner` count (live count via lightweight query in the layout).

**Admin Dashboard surface** (`src/pages/admin/AdminDashboard.tsx`):
- Add an "Agreements awaiting your signature" card with the count + a CTA linking to `/admin/agreements?tab=pending`.

### 7. Notification emails (via existing `sendSystemEmail` infrastructure)

New rows in `system_email_definitions` (migration; tokens substituted by helper):
- `etransfer_anticipated` → planner — body item #2 above.
- `agreement_your_turn` → next signer — "It's your turn to sign the agreement for {{event_name}}".
- `agreement_awaiting_approval` → planner — "All signers have signed {{event_name}}. Your counter-signature is needed."
- `agreement_fully_executed` → all signers + planner — "The agreement for {{event_name}} is now fully executed."

All four use the existing branded shell from `_shared/system-email.ts`, so no edge-function scaffolding is required.

### Files

**New:**
- `src/components/SignaturePad.tsx`
- `src/pages/admin/AdminAgreements.tsx`
- `supabase/migrations/<ts>_agreement_planner_workflow.sql` (columns above + signing_state + system_email_definitions seed rows)

**Edited:**
- `src/components/admin/CreateBookingLinkDialog.tsx` — step reorder, embed payment terms in Invoice, signer ordering UI, generate `signer_token`.
- `src/pages/BookingWizard.tsx` — step reorder, `?signer=` mode, drawn signatures, consent checkbox, legal disclosure.
- `supabase/functions/lookup-booking/index.ts` — accept signer token, capture IP/UA, sequential notify-next-signer, planner notification on completion, eTransfer email trigger.
- `src/pages/admin/AdminDashboard.tsx` — "Pending your signature" card.
- `src/components/admin/AdminLayout.tsx` (or wherever the sidebar lives) — new nav link with badge.
- `src/App.tsx` — register `/admin/agreements` route.

No new external dependencies. SignaturePad uses raw canvas (no library) to keep bundle small.
