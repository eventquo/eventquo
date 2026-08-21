---
name: Xero Accounting Integration
description: Xero two-way sync — OAuth, account mapping, approval queue, cron push, webhook
type: feature
---
Settings → Integrations has an **Accounting** category; Xero is the first provider (`XeroIntegration.tsx`).

- OAuth 2.0 with EventQuo's own Xero app (secrets `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET`, `XERO_WEBHOOK_KEY`). State is HMAC-signed via `_shared/signed-state.ts`; callback is `<supabase-url>/functions/v1/xero-oauth-callback`.
- Tokens live in `org_xero_connections` (service-role only RLS); refresh token rotates on every refresh — always persist the new pair. `get_xero_connection_status` RPC / `xero-manage` `status` returns a token-free summary.
- Sync modes: `auto` (queued approved), `approval` (queued pending, admin approves in UI), `manual`. A trigger on `payments` enqueues into `xero_pending_syncs`; cron `xero-process-queue` runs every 10 min.
- Mappings in `org_xero_mappings` (`revenue`, `tax`, `payment_account`, `expense_category:<id>`); Xero chart of accounts + tax rates cached in `org_xero_accounts`.
- Cross-reference columns: `payments.xero_invoice_id/xero_payment_id`, `clients.xero_contact_id`, `expenses.xero_id/xero_source` (unique per org to avoid re-import duplicates).
- Xero data is used only for this feature — no AI training, cross-customer aggregation, or resale.
