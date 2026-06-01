# Support Ticketing System

A full FreshDesk-style ticketing module with portals for admins, partners, clients, and vendors, plus email-to-ticket and dedicated-rep routing.

## 1. Database schema (one migration)

New tables (all RLS + GRANTs):

- **support_reps** — Super-admin team members who can be assigned. Fields: `user_id`, `display_name`, `email`, `avatar_url`, `is_active`.
- **support_rep_assignments** — Routing rules.
  - `partner_id` (nullable) — default rep for every org belonging to this partner.
  - `org_id` (nullable) — per-org override (wins over partner default).
  - `rep_user_id` — assigned support rep.
  - Unique on `(partner_id)` where org_id null, and on `(org_id)` where partner_id null.
- **support_tickets**
  - `org_id`, `partner_id` (denormalized), `requester_user_id`, `requester_email`, `requester_name`, `requester_role` (admin/partner_admin/client/vendor)
  - `subject`, `description_html`, `status` (open/pending/on_hold/resolved/closed), `priority` (low/normal/high/urgent), `source` (portal/email/chat)
  - `assigned_rep_id`, `category`, `tags text[]`
  - `sla_policy_id`, `first_response_due_at`, `resolution_due_at`, `first_responded_at`, `resolved_at`, `closed_at`
  - `external_message_id` (for email-to-ticket dedup), `ticket_number` (serial per project)
- **support_ticket_messages** — Threaded replies. `ticket_id`, `author_user_id`, `author_role`, `body_html`, `is_internal_note`, `email_message_id`.
- **support_ticket_attachments** — `ticket_id`, `message_id`, `file_path`, `mime_type`, `size_bytes`.
- **support_sla_policies** — `name`, `priority`, `first_response_minutes`, `resolution_minutes`, `business_hours_only`, `is_default`.
- **support_canned_responses** — `name`, `body_html`, `created_by`, `shared` boolean.
- **support_csat_ratings** — `ticket_id`, `rating` (1-5), `comment`, `submitted_at`.

Storage bucket: `support-attachments` (private).

Helper RPC `resolve_ticket_rep(_org_id uuid)` → returns rep user_id by checking org override first, then partner default, then NULL (unassigned bucket).

Trigger `assign_ticket_rep_on_insert` → calls resolver, fills `assigned_rep_id`, `partner_id`, applies default SLA.

## 2. Edge functions

- **support-create-ticket** — Validates input, inserts ticket + first message, handles attachments, sends notification email to assigned rep + confirmation to requester.
- **support-reply-ticket** — Adds a message, updates status, sends email notification to the other party.
- **support-inbound-email** — Reuses Nylas inbox. Webhook/hook that:
  - Parses inbound email; if subject contains `[Ticket #N]` → appends as reply.
  - Otherwise creates new ticket with `source='email'`, resolves requester by email lookup across `profiles`, `clients`, `vendors`, `partner_users`.
- **support-csat-submit** — Public endpoint with token to submit rating.

## 3. UI — Super Admin

- `/super-admin/support` — Tickets queue. Filters: status, priority, rep, partner, org, tag, search. Bulk actions (assign, status, tag, delete). Stats header (open, overdue, unassigned, CSAT).
- `/super-admin/support/:id` — Ticket detail. Two-column: conversation thread + sidebar (requester, org/partner, status/priority/rep/tags pickers, SLA timers, internal notes toggle, canned responses inserter).
- `/super-admin/support/settings` — Tabs:
  - **Reps** — Add/remove support reps.
  - **Routing** — Per-partner default rep + per-org overrides table.
  - **SLA policies** — CRUD.
  - **Canned responses** — CRUD.

## 4. UI — Portals (ticket submission + history)

Add a "Support" page in each portal layout:

- `/admin/support` — Admin (CRM owner) tickets.
- `/partner/support` — Partner admin tickets.
- `/client/support` — Client tickets (within client portal).
- `/vendor/support` — Vendor tickets.

Each portal page:
- List of own tickets with status pills.
- "New ticket" dialog (subject, priority, description, attachments).
- Ticket detail with threaded conversation, reply box, CSAT prompt when resolved.

The existing **SupportChat** component is kept but a banner directs users to the new ticketing system; we'll leave chat as-is to avoid scope creep.

## 5. Routing logic

```text
on ticket insert:
  partner_id = org_partners lookup (first partner of org)
  override = support_rep_assignments where org_id = ticket.org_id
  if override: rep = override.rep_user_id
  elif partner_id: rep = support_rep_assignments where partner_id = partner_id
  else: rep = NULL  (lands in "Unassigned" queue)
```

## 6. Notifications

- Email to assigned rep on new ticket and on requester reply.
- Email to requester on rep reply (excluding internal notes) and status change to resolved (with CSAT link).
- Push notification (reuses `send-push-notification`) to rep.

## 7. Out of scope for v1

- Business-hours SLA calendars (only flat minutes).
- Multi-language templates.
- AI auto-categorization (placeholder hook only).
- Twitter/social ticket sources.

## Technical notes

- `assigned_rep_id` references `auth.users.id` (no FK) since reps are super-admins.
- RLS:
  - Super admins: full access.
  - Assigned rep: read/write own assigned tickets.
  - Requester: read/write own tickets only (via `requester_user_id = auth.uid()` or `requester_email = lower(jwt email)`).
  - Internal notes hidden from requester via column-level filtering in select policies or by always querying through a `SECURITY DEFINER` RPC `get_ticket_thread(_id, _viewer)`.
- Ticket numbers: per-project sequence `support_ticket_number_seq`.
- Email-to-ticket: matches subject regex `\[Ticket #(\d+)\]`; replies append using `In-Reply-To` if present.
- Reuse existing Lovable Cloud email infra for outbound notifications.
- Storage policies on `support-attachments` keyed by ticket folder; signed URLs for downloads.

After approval I'll ship in order: migration → edge functions → super admin UI → portal pages → email-to-ticket wiring.
