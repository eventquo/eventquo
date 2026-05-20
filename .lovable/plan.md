# Proposals Feature

Add negotiable, contact-facing **Proposals** as a sibling to Invoices inside Accounting. Proposals live separately from invoices/payments so the Accounting Invoices view stays clean. When approved, an admin manually converts a proposal into a new event (carrying over package, add-ons, and line items).

## 1. Where it lives

- **Accounting → new "Proposals" tab** (sibling to Invoices). Top-level CTA "+ New Proposal".
- Accounting Invoices list is untouched; proposals never appear there.
- Contact detail page → new "Proposals" sub-section listing that contact's proposals (read-only links into the Proposals tab editor).

## 2. Proposal builder (super intuitive, single page)

Layout: left = editor, right = live preview that mirrors what the client sees.

Sections, top-to-bottom:
1. **Header** — Title, attached **Contact** (searchable picker, required), Event type, Expiry date.
2. **Cover note** — Rich-text intro / scope of work.
3. **Package** — Pick from existing **Pre-built packages** (reuses Package & Add-on Builder). Auto-fills line items; fully editable after insertion.
4. **Line items** — qty, description, unit price, tax. Subtotal / tax / total auto-computed using org currency (`useOrgCurrency`).
5. **Optional add-ons** — Toggleable upsell rows the client can check on/off; total updates live in their view.
6. **Terms** — Rich-text.
7. **Footer actions** — Save Draft · Preview · **Send to Contact** (generates public link + emails it).

Statuses: `draft → sent → viewed → approved | declined | expired`.

## 3. Client-facing public link

- Route: `/p/:token` (token = unguessable, stored on proposal row).
- No login. Renders cover note, package, line items, optional add-ons (toggleable), totals.
- Buttons: **Approve**, **Decline** (with optional comment), **Request changes** (comment thread).
- Approve captures name + timestamp + IP; locks the proposal.
- Email notifications to org admin on view / approve / decline / comment (reuses `send-alert-email`).

## 4. Approval → Event conversion (manual)

On an approved proposal, admin sees **"Create Event from Proposal"** button.
- Opens existing event creation flow pre-filled with: client (from attached contact), package, line items, add-ons (only the ones the client toggled on), totals.
- Proposal row links back to the new event for traceability.
- Optional checkbox on conversion: "Also create first invoice now" (routes through existing invoice creation).

## 5. Event creation — "Start from previous proposal"

In the New Event dialog, add a top-of-flow toggle:
- **Start from scratch** (current behavior)
- **Start from proposal** → picker of recent proposals (approved listed first, then drafts/sent). Selecting one prefills the event the same way conversion does.

## 6. Data model (technical)

New tables:

- **`proposals`**
  - `id`, `org_id`, `contact_id` (→ `clients`), `title`, `status`, `cover_note` (html), `terms` (html)
  - `subtotal`, `tax_rate`, `total`, `currency`
  - `public_token` (unique), `expires_at`, `sent_at`, `viewed_at`, `approved_at`, `declined_at`
  - `approved_by_name`, `approved_by_ip`
  - `converted_event_id` (→ `trips`, nullable)
  - `package_id` (→ existing packages, nullable — for reference only; line items are denormalized)
  - `created_by`, timestamps

- **`proposal_line_items`** — `id`, `proposal_id`, `sort_order`, `description`, `quantity`, `unit_price`, `tax_rate`, `subtotal`, `is_optional` (bool), `client_accepted` (bool, default true for required / false for optional until toggled), `source_addon_id` (nullable).

- **`proposal_comments`** — `id`, `proposal_id`, `author_type` ('client'|'admin'), `author_name`, `body`, `created_at`.

- **`proposal_activity`** — `id`, `proposal_id`, `event` ('sent'|'viewed'|'approved'|'declined'|'commented'|'converted'), `meta jsonb`, `created_at`.

RLS: standard org-scoped via `get_user_org_id()`. Public read via SECURITY DEFINER RPC `get_proposal_by_token(_token)` + `submit_proposal_decision(_token, …)` / `add_proposal_comment(_token, …)` — same pattern used by existing booking-lookup hardening.

## 7. Edge functions

- `send-proposal` — generate token if missing, send branded email with link, log activity, set `sent_at`.
- `proposal-decision` — accept/decline payload from public page, write activity, fire `send-alert-email` + push notification to org admins.

## 8. Files to add / edit

New:
- `src/pages/admin/AdminProposals.tsx` (list view)
- `src/pages/admin/AdminProposalEditor.tsx` (builder)
- `src/pages/PublicProposal.tsx` (public `/p/:token`)
- `src/components/admin/proposals/*` (LineItemsTable, AddOnPicker, StatusBadge, ActivityTimeline, ContactPicker)
- `supabase/functions/send-proposal/index.ts`
- `supabase/functions/proposal-decision/index.ts`

Edit:
- Accounting hub (add Proposals tab next to Invoices)
- New Event dialog (add "Start from proposal" option)
- Contact detail (Proposals section)
- `src/App.tsx` (route for `/p/:token` and admin proposal routes)

## 9. Out of scope (flag for follow-up)

- Stripe deposit-on-approval (can be a later toggle: "require deposit to approve").
- E-signature on proposal (separate from Agreements module).
- Versioning / revision history beyond the activity log.
