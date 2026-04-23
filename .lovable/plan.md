

## Capture Sent Mail From Gmail / Outlook Apps Into the CRM Timeline

### What's actually wrong

The plumbing for this already exists — the `email-webhook` function handles `message.created` for both inbound and outbound, computes direction by comparing the sender to the connected mailbox address, links to the matching CRM contact by recipient email, and inserts into the `emails` table. But emails sent from the native Gmail/Outlook/iCloud app aren't showing up. There are three real reasons this fails today:

1. **The Nylas webhook only subscribes to inbound messages.** Nylas v3's `message.created` trigger fires only for messages arriving in the inbox by default. Sent-folder messages need a separate trigger: **`message.send_success`** (for Nylas-API sends) doesn't help here, but **`folder.updated`** + Sent-folder poll, or a periodic **Sent-folder backfill job**, does. The cleanest fix is to add a lightweight **periodic sent-folder pull** for each connected account, since Nylas v3 doesn't emit a webhook for "user sent this from Gmail app".

2. **Contact matching is too strict.** Today we only match by exact `email = recipient`. We need to also check secondary email fields, contact CC fields, and to-list addresses (when sending from the app to multiple recipients).

3. **No backfill on connect.** When a user first connects Gmail, only newly-sent messages get captured. Existing recent sent mail is invisible. We should pull the last N days of Sent items on connect.

### The fix — three pieces

**1. New scheduled function: `pull-sent-mail` (runs every 2 minutes via pg_cron)**

For each row in `connected_email_accounts`:
- Track a `last_sent_pull_at` cursor (new column).
- Call Nylas v3 `GET /v3/grants/{grant_id}/messages?in=SENT&received_after={cursor}&limit=50`.
- For each returned message, run the same insert-into-`emails` logic the webhook uses (extracted into a shared helper `_shared/ingest-email.ts`):
  - Dedup by `external_message_id` (Nylas id + RFC `message_id`).
  - Compute direction = outbound (sender = account email).
  - Match recipient to a CRM contact (across `email`, `secondary_email`, all `to[]` recipients).
  - Insert with `thread_id` so it appears on the contact timeline.
- Update cursor.

**2. Backfill on connect**

In `email-oauth-callback`, after a successful grant, call `pull-sent-mail` once with a 30-day cursor for that account so the user sees recent history immediately.

**3. Strengthen contact matching in the shared ingest helper**

Currently only matches `clients.email = recipient`. Update to also check:
- `clients.secondary_email`
- All `to[]` addresses (a sent email to 3 contacts should appear on all 3 timelines — insert one `email` row per matched client, or a single row with a join table)
- Case-insensitive comparison

For multi-recipient sends, the simplest approach: keep one `emails` row but also write rows to a new `email_contact_links` table so the email appears on every matched contact's timeline. (Or, simpler still: keep current 1:1 model and just attach to the *first* matched contact, leaving multi-link as a follow-up.)

**4. Refactor webhook + new puller to share code**

Extract the existing inbound/outbound insert logic from `email-webhook/index.ts` lines 86-160 into `supabase/functions/_shared/ingest-email.ts`. Both `email-webhook` and `pull-sent-mail` call it. This guarantees identical dedup, contact matching, and bounce detection regardless of source.

### Files touched

| File | Change |
|---|---|
| New migration | Add `connected_email_accounts.last_sent_pull_at timestamptz`; schedule `pull-sent-mail` cron every 2 minutes |
| `supabase/functions/_shared/ingest-email.ts` | **New** — extracted ingest helper (dedup + contact match + insert) |
| `supabase/functions/email-webhook/index.ts` | Refactor `message.created` branch to call shared helper |
| `supabase/functions/pull-sent-mail/index.ts` | **New** — iterates connected accounts, pulls recent Sent messages from Nylas, ingests via shared helper |
| `supabase/functions/email-oauth-callback/index.ts` | After upsert, fire-and-forget call to `pull-sent-mail` for that account with a 30-day backfill window |
| `src/components/admin/EmailSyncSettings.tsx` | Add "Sync sent mail now" button + show `last_sent_pull_at` per account |

### What stays the same

- The `email-webhook` continues to handle inbound messages, opens, clicks, bounces in real time — unchanged.
- Outbound emails sent through the in-app composer still log directly to `emails` at send time (no double-insert because dedup by Nylas message_id catches the puller's later attempt).
- Sent emails with no matching CRM contact are stored with `client_id = null` (consistent with current behavior) so they still appear in the Inbox view but not on a contact's timeline until the contact is created.

### Out of scope

- Multi-recipient timeline links (one email showing on multiple contacts) — keep current 1:1 for now.
- Capturing emails sent by *other* employees from their own Gmail when those Gmail accounts aren't connected to EventQuo — impossible without their grants.
- Drafts and scheduled-send capture.

