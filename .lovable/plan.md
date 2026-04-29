# Bulk Merge Contacts + Create Vendor from Contacts

Add two multi-select actions to the contacts BulkActionBar (used in `AdminClients`, `FlowContactsDrilldown`, etc.) and surface a vendor-link notice on contact details.

## 1. Bulk action: Merge Contacts

Add a "Merge" button to `BulkActionBar.tsx` (visible only when `selectedIds.length >= 2` and `tagConfig.fkColumn === "client_id"`). Clicking opens a new `MergeContactsDialog`.

**Dialog UX**
- Lists all selected contacts as radio cards. User picks the **Primary**.
- Shows a per-field preview of the merged result. For "winner-takes" fields the primary wins unless empty (then first non-empty from others, in selection order).
- "Append" fields are concatenated with a separator and source label.
- Confirm button → "Merge N contacts into [Name]" (destructive accent). Show progress + final toast.

**Field merge rules** (single source of truth — used in dialog preview AND server merge):

| Field | Rule |
|---|---|
| `first_name`, `last_name`, `email`, `phone`, `phone_ext`, `client_type`, `company_name`, `company_id`, `website`, `address`, `location`, `source`, `instagram`, `facebook`, `x_handle`, `linkedin`, `tiktok`, `pipeline_stage_id`, `owner_user_id`, `card_brand`, `card_last4`, `stripe_customer_id`, `user_id`, `has_portal_access` | Primary wins; if primary empty/null, take first non-empty from others |
| `notes` | Append all (primary first), separated by `\n\n--- Merged from {Name} ({date}) ---\n` |
| `is_read` | OR (true if any true) |
| `is_unsubscribed`, `email_status`, `email_bounced_at` | Most restrictive wins (unsubscribed/bounced trumps active) |
| `pipeline_stage_dates` (jsonb) | Shallow merge, primary keys win |
| `created_at` | Earliest |
| `updated_at` | now() |

**Related-row reassignment** (re-point all FKs from duplicate IDs → primary, then delete duplicates). Tables to update via a single edge function `merge-contacts`:
- `appointments`, `call_log`, `chat_messages`, `client_comments` (notes), `client_file_folders`, `contact_tags` (dedupe on `tag_id`), `email_batch_recipients`, `emails`, `event_todos.assigned_client_id`, `form_submissions`, `payments`, `rental_orders`, `trip_clients`, `trips.client_id`, `vendor_contacts` (dedupe on `vendor_id`), `flow_enrollments` where `entity_type='contact'`, `client_notes` / `contact_notes` (whichever exists), `tasks`, `pipeline_stage_dates` activity rows.
- For each table: `UPDATE ... SET client_id = primary WHERE client_id = ANY(duplicates)` then resolve unique-constraint conflicts (delete dupes after merge).
- Append duplicate notes into primary's `notes` field per the rule above before deleting.
- Finally `DELETE FROM clients WHERE id = ANY(duplicates)` (cascades clean up leftovers).
- Wrap in a transaction; org-scoped (verify all ids belong to caller's org).

**New files**
- `src/components/admin/MergeContactsDialog.tsx` — selection UI + preview + invokes the edge function.
- `supabase/functions/merge-contacts/index.ts` — RBAC (admin), org check, transactional merge using the rules above, returns merged contact id.

## 2. Bulk action: Create Vendor From Contacts

Add a "Create Vendor" button (same visibility rule as Merge). Opens `CreateVendorFromContactsDialog`.

**Dialog UX**
- Vendor `name` field (default = primary contact's `company_name` or "{Last Name} Group").
- Optional `category` and `vendor_type` (default `service`).
- "Primary contact" radio (same selection as Merge primary).
- Pre-fills `email`, `phone`, `website`, `address`, `instagram`, `facebook`, `x_handle`, `linkedin`, `tiktok` from the primary contact (editable).
- Submit → insert into `vendors`, then insert one `vendor_contacts` row per selected contact (`is_primary=true` for chosen primary). All scoped to `org_id` (trigger sets it).
- Toast + offer "View Vendor" link to `/admin/vendors/:id`.

Implemented client-side (no edge function needed — RLS already permits admin inserts).

**New file**
- `src/components/admin/CreateVendorFromContactsDialog.tsx`

## 3. Contact Detail vendor-link notice

In `src/pages/admin/AdminClientDetail.tsx`, query `vendor_contacts` for the current `client_id`, joining vendor name. If any rows exist, render a prominent banner inside the main contact info Card (top of card, below the avatar/name block):

```
┌─────────────────────────────────────────────┐
│ ⚠ This Contact is Part of a Vendor Group   │
│ Linked to: Acme Co., Beta Co. → View vendor │
└─────────────────────────────────────────────┘
```

- Style: amber/gold left-border + soft amber bg (`bg-amber-50 dark:bg-amber-950/30 border-l-4 border-amber-500`), `Building2` icon, vendor names as inline links navigating to `/admin/vendors/{id}`.
- Refetch when component mounts; lightweight single query.

## 4. Wiring in BulkActionBar

Extend `BulkActionBarProps` with two optional callbacks: `onMergeContacts?(ids: string[])` and `onCreateVendor?(ids: string[])`. Render the buttons only when handlers exist (so vendor list and other consumers aren't affected). Buttons show inline on desktop and as grid cells on mobile (matches existing pattern). Merge requires `selectedCount >= 2`; Create Vendor requires `>= 1`.

Wire callbacks in `AdminClients.tsx` and `FlowContactsDrilldown.tsx` to open the new dialogs and refresh the list on success.

## Technical Details

- Edge function `merge-contacts` deployed with `verify_jwt = false`; validates JWT in code, checks `is_admin()` and that all client ids share the caller's `org_id`.
- Use Zod for body validation: `{ primary_id: uuid, duplicate_ids: uuid[] (1..20) }`.
- Single Postgres transaction via service-role client; on conflict during FK reassign, delete the conflicting duplicate row first (e.g., a duplicate `contact_tags` with same `(client_id, tag_id)`).
- No schema migration required — `vendor_contacts` and all FKs already exist.
- Bulk action visibility keyed off `tagConfig.fkColumn === "client_id"` so vendor-list bulk bar (`vendor_tags`) stays unchanged.
- Cache invalidation: after merge/create, dialogs call `onTagsAdded?.()` / a new `onComplete?.()` to refetch the parent list.

## Files

**New**
- `src/components/admin/MergeContactsDialog.tsx`
- `src/components/admin/CreateVendorFromContactsDialog.tsx`
- `supabase/functions/merge-contacts/index.ts`

**Edited**
- `src/components/admin/BulkActionBar.tsx` — add Merge + Create Vendor buttons and props
- `src/pages/admin/AdminClients.tsx` — wire dialogs
- `src/components/admin/FlowContactsDrilldown.tsx` — wire dialogs
- `src/pages/admin/AdminClientDetail.tsx` — vendor-group banner
