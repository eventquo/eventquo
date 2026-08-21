# Xero Accounting Integration

Add an **Accounting** category to Settings → Integrations, starting with Xero. Each organization connects its own Xero account, and EventQuo keeps invoices, payments, clients, expenses, accounts and tax rates in sync both ways.

## What the user gets

**Connect screen (Settings → Integrations → Accounting → Xero)**
- "Connect to Xero" button that runs the Xero consent flow and comes back with the org's Xero organisation(s) listed.
- If the account has multiple Xero organisations (tenants), the admin picks which one EventQuo posts to.
- Connected state shows the Xero organisation name, base currency, last sync time, token health, "Sync now", and "Disconnect".

**Sync mode toggle** (per organization)
- **Fully automatic** — invoices sync the moment they're sent, payments the moment they're recorded, nothing to approve.
- **Automatic with approval** — every change lands in a "Pending sync" queue on the Xero settings screen; the admin reviews and approves (or approves all) before anything is pushed.
- Either mode also has manual "Sync to Xero" buttons on individual invoices and a bulk sync action.

**Mapping screen**
- Pull Xero's chart of accounts and tax rates, then map:
  - EventQuo revenue → a Xero sales account (default, plus per-service-line override via existing invoice line item settings).
  - Each EventQuo expense category → a Xero expense account.
  - Each EventQuo tax (from Billing & Taxes) → a Xero tax rate.
  - Payment provider (Stripe/Square/Helcim) → the Xero bank/clearing account payments are reconciled into.
- Unmapped items are flagged and blocked from syncing rather than pushed to a wrong account.

**Client billing flow**
- Sending an invoice creates/updates an AUTHORISED Xero sales invoice against a Xero contact (matched by email, created if new). The Xero invoice number and a deep link show on the invoice in EventQuo.
- Recording a payment (Stripe/Square/Helcim webhook or manual) posts a matching Xero payment to the mapped bank account, so the invoice reconciles.
- Voiding/deleting an EventQuo invoice voids the Xero invoice; edits to an unpaid invoice update it in place.
- Deposits/installments push as separate invoices matching the existing payment-terms split.

**Expenses**
- Xero bills and spend-money transactions are pulled into the Accounting module's Expenses tab (read-only, marked "from Xero", non-deletable in EventQuo) with category assigned by the account mapping.
- Existing EventQuo expenses stay local unless the admin opts into pushing them as Xero bills.
- Accounting reports (P&L, category breakdowns) then reflect both sources.

**Sync activity log**
- A per-org log of every sync attempt: entity, direction, status, Xero ID, error message, retry button. Failures raise an alert through the existing alert preferences.

## Availability

Available on all paid tiers (hidden/locked during nothing — trials included, consistent with other integrations). Gated behind the org's active subscription only.

## Prerequisite: Xero developer app

Xero is not available as a managed Lovable connector, so EventQuo needs its own Xero app (one app, all customers connect through it):
1. Create a free developer account at developer.xero.com and add an **OAuth 2.0 Web App**.
2. Redirect URI: `https://app.eventquo.com/integrations/xero/callback` (plus the preview URL for testing).
3. Scopes: `offline_access openid profile email accounting.transactions accounting.contacts accounting.settings accounting.reports.read`.
4. Copy the Client ID and Client Secret — these get stored as backend secrets (`XERO_CLIENT_ID`, `XERO_CLIENT_SECRET`); they are never exposed to the browser.
5. For public listing later, Xero requires app certification; uncertified apps are limited to 25 connected organisations, which is fine to start.

## Technical outline

**Data**
- `org_xero_connections` — org_id (unique), tenant_id, tenant_name, access_token, refresh_token, expires_at, base_currency, sync_mode (`auto` | `approval`), connected_by, last_sync_at, status. RLS: org admins read a redacted view; tokens only touched by edge functions with the service role (same pattern as `google_drive_connections`).
- `org_xero_mappings` — org_id, mapping_type (revenue / expense_category / tax / payment_account), local_id, xero_account_code or xero_tax_type.
- `xero_sync_log` — org_id, entity_type, entity_id, direction, status, xero_id, payload_hash, error, created_at.
- `xero_pending_syncs` — queue used in approval mode; approved rows are handed to the push function.
- Add `xero_invoice_id`, `xero_contact_id`, `xero_payment_id` columns to `payments` / `clients` / `expenses` for idempotent upserts.

**Edge functions**
- `xero-oauth-start` / `xero-oauth-callback` — PKCE + signed state (org_id + nonce, HMAC-verified, matching the hardening already applied to calendar OAuth), token exchange, tenant list, store connection.
- `xero-refresh-token` — shared helper; Xero refresh tokens rotate on every use, so the new pair is written back atomically. A 60-day idle disconnect surfaces as a "reconnect required" banner.
- `xero-sync-push` — contacts, invoices, payments, optional expense bills; batched, idempotent by stored Xero IDs.
- `xero-sync-pull` — chart of accounts, tax rates, bills/spend-money since last sync cursor.
- `xero-webhook` — Xero webhook receiver with the required intent-to-receive HMAC handshake, so Xero-side edits flow back.
- Existing payment webhooks (Stripe/Square/Helcim) enqueue a Xero payment push after marking a payment paid.
- A scheduled job runs the pull sync hourly and retries failed pushes with backoff; repeated 4xx stops the retry loop and surfaces the error instead of hammering Xero (rate limits: 60 calls/min, 5000/day per tenant).

**Frontend**
- `src/components/admin/XeroIntegration.tsx` (connect/status/sync-mode/log) + `XeroMappingPanel.tsx`, registered in `ConnectionsApiSettings.tsx` under a new `accounting` category with a Xero logo.
- Invoice detail and the Accounting module gain a small "Synced to Xero" badge with a link out, plus a manual sync action.
- New route `/integrations/xero/callback` to complete the OAuth handoff.

## Build order

1. Xero app credentials + secrets, `org_xero_connections` table, OAuth start/callback, connect UI in a new Accounting integrations category.
2. Pull chart of accounts + tax rates; mapping screen.
3. Push contacts + invoices, with sync-mode toggle and approval queue.
4. Push payments on payment events; reconcile against mapped bank accounts.
5. Pull bills/spend-money into Expenses; surface in accounting reports.
6. Webhooks, scheduled sync, retry/backoff, sync activity log and failure alerts.
