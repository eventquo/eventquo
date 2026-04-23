

## System Email Templates — Per-Org Customization

You already have two related systems:

1. **Email Alerts** (`Settings → Email Alerts`) — controls *internal* notifications sent TO admins ("New Lead", "Payment Received", etc.).
2. **Message Templates** (`Settings → Message Templates`) — *manual* templates planners pick when composing one-off emails.

What's missing is a third bucket: **System Emails** — automated emails sent FROM the platform TO clients/leads when something happens (portal invite, invoice created, booking link sent, etc.). Today these are hardcoded HTML in edge functions. Each org admin should be able to enable/disable them and customize subject + body.

### What I'll build

**1. New "System Emails" settings page** (`Settings → Communications → System Emails`)

A dashboard that lists every automated outbound email with:
- Toggle (Enabled / Disabled)
- Editable **Subject**
- Editable **Body** (rich text with token support — `{{client_first_name}}`, `{{trip_name}}`, `{{amount}}`, `{{action_link}}`, etc.)
- "Reset to default" button per email
- "Send test to me" button

Grouped by category:

| Category | System Email | Trigger |
|---|---|---|
| Client Portal | Portal Invite (new client) | Admin sends invite |
| Client Portal | Portal Access Reminder | Admin re-sends to existing user |
| Client Portal | Added to Event | Client added to a trip |
| Invoices | Invoice Created | New invoice issued |
| Invoices | Invoice Due Reminder | 3 days before due |
| Invoices | Invoice Overdue | Day after due date |
| Invoices | Payment Received Receipt | Payment recorded |
| Bookings | Booking Link Sent | Planner sends booking link |
| Bookings | Booking Reminder | Link unopened after 3 days |
| Bookings | Agreement Signed Confirmation | Client signs |
| Forms | Form Fill Requested | Planner requests form fill |
| Forms | Form Submission Receipt | Client submits a form |
| Itinerary | Itinerary Ready | Itinerary marked complete |
| Vendors | Vendor Invite | Planner invites a vendor |
| Vendors | Vendor Assigned to Event | Planner assigns vendor |
| Team | Team Member Invite | Admin invites staff/admin |
| Chat | New Chat Message (to client) | Admin replies via widget |

**2. Database**

Two new tables:

```text
system_email_definitions  (seed table — global)
  key (PK)              e.g. 'invoice_created'
  category              'invoices' | 'portal' | 'bookings' | …
  label                 'Invoice Created'
  description           'Sent when a new invoice is issued'
  default_subject
  default_body_html
  available_tokens      jsonb (list of token keys + descriptions)
  sort_order

system_email_settings  (per-org overrides)
  id (PK)
  org_id (FK)
  email_key (FK → system_email_definitions.key)
  enabled       boolean default true
  subject       text (nullable → falls back to default)
  body_html     text (nullable → falls back to default)
  unique (org_id, email_key)
```

RLS: org admins can read/write their own org's `system_email_settings`. Definitions table is readable by all authenticated.

**3. Shared edge function helper** (`supabase/functions/_shared/system-email.ts`)

A single helper used by every outbound edge function:

```text
sendSystemEmail({
  org_id,
  email_key,        // e.g. 'invoice_created'
  to,               // recipient
  tokens            // { client_first_name, amount, action_link, … }
})
```

It:
1. Loads org's override row (or falls back to defaults).
2. Returns early if disabled.
3. Substitutes `{{tokens}}` in subject + body.
4. Wraps body in the standard branded EventQuo shell (header/footer/logo from org branding).
5. Sends via Resend from `notifications@eventquo.com`.
6. Logs to `email_send_log`.

**4. Refactor existing edge functions to use the helper**

Replace the inline HTML in:
- `notify-invoice` → `invoice_created`
- `invite-contact` → `portal_invite`, `portal_reminder`, `event_added`
- `invite-vendor` → `vendor_invite`, `vendor_event_assigned`
- `invite-admin` → `team_invite`
- `notify-itinerary-complete` → `itinerary_ready`
- `guest-chat` (client side) → `chat_message_to_client`
- `lookup-booking` (planner-sent links) → `booking_link_sent`, `agreement_signed`

**5. New scheduled emails** (cron-driven, doesn't exist today)

- `invoice_due_reminder` — daily cron scans invoices due in 3 days
- `invoice_overdue` — daily cron scans invoices past due (already an *internal* alert key, now also goes to client)
- `booking_link_reminder` — daily cron, unopened booking links >3 days

These reuse the existing `process-batch-send` cron pattern.

### How it looks in the UI

```text
Settings → Communications → System Emails

┌─ Invoices ─────────────────────────────────┐
│ ◉ Invoice Created            [On] [Edit]  │
│   Sent when a new invoice is issued        │
│                                            │
│ ◉ Invoice Due Reminder       [On] [Edit]  │
│   Sent 3 days before the due date          │
│                                            │
│ ◉ Invoice Overdue            [On] [Edit]  │
│   Sent the day after an invoice goes past  │
└────────────────────────────────────────────┘
```

Clicking **Edit** opens a side panel:
- Subject input
- Body rich-text editor with token chips at the top
- Live preview using sample data
- "Send test to my email" button
- Save / Reset to default

### Technical notes (for reference)

- The token substitution layer mirrors the existing agreement template pattern (`[[bracket_syntax]]`) — using `{{token}}` to avoid collision.
- Reuse `EmailBuilder` from `EmailTemplatesSettings` for consistent editing UX (or a stripped-down version since system emails have a fixed wrapper).
- Default templates are the existing HTML extracted from edge functions, parameterized.
- Migration seeds `system_email_definitions` with all rows + extracted defaults.
- All sends still pass through the existing `email_send_log` table for auditing.

### Out of scope

- The internal "Email Alerts" page stays as-is (separate purpose: admin notifications, not client emails).
- No new third-party email provider — keeps Resend.
- No drag-and-drop block builder for system emails (rich text + tokens only) to avoid scope creep. Can add later if requested.

