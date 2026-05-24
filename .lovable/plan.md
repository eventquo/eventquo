
# Make the Inbox Work Like Gmail / Outlook

Today the inbox is **one-way and flat**: Nylas pushes incoming messages into the `emails` table, we store them with `is_read` and a `client_id`, and that's it. There are no folders, no labels, no archive/trash/star, no "move", and nothing we do in EventQuo is ever pushed back to Gmail/Outlook. That's why it feels like a separate space.

To make it feel like Gmail/Outlook itself — same folders, same counts, same read/unread, same deletions, in both directions — we need to rebuild the inbox around the provider's own model and make every action round-trip through Nylas.

---

## What "feels the same" actually means

Five things must always match between Gmail/Outlook and EventQuo:

1. **Folder/label structure** (Inbox, Sent, Drafts, Spam, Trash, Archive, All Mail, plus user folders/labels like "Clients/2026")
2. **Per-message state** (read/unread, starred/flagged, folder/labels)
3. **Lifecycle events** (new message, moved, deleted, restored, permanently deleted)
4. **Outbound actions** (send, reply, forward, draft save) appear in the provider's Sent/Drafts
5. **Threads** (conversations grouped exactly as the provider groups them)

---

## Plan

### 1. Model folders & labels as first-class data

New tables (provider-agnostic, works for both Gmail labels and Outlook folders):

- `email_folders` — one row per provider folder/label per connected account
  - account_id, provider_folder_id, name, parent_id, type (`inbox|sent|drafts|trash|spam|archive|all|important|starred|custom`), unread_count, total_count, color, is_system
- `email_message_folders` — join table (a Gmail message can be in multiple labels; Outlook message lives in one folder, modeled as a single row)
  - email_id, folder_id

Extend `emails`:
- `is_starred bool`, `is_trashed bool`, `is_draft bool`, `is_archived bool`
- `provider_updated_at timestamptz` (last state we know from provider)
- `sync_version int` (optimistic concurrency for outbound actions)
- `pending_action jsonb` (queued change waiting to be pushed to provider)

### 2. Real-time inbound sync (Provider → EventQuo)

Expand `email-webhook` to handle the full Nylas v3 event set, not just `message.created`:

- `message.created` → insert + attach folders
- `message.updated` → update read/star/folder membership
- `message.deleted` → mark trashed or hard-delete
- `folder.created/updated/deleted` → mirror into `email_folders`
- `thread.replied` → re-thread

Each handler is **idempotent** and uses `provider_updated_at` to ignore stale events.

### 3. Real-time outbound sync (EventQuo → Provider)

New edge function `email-action-dispatcher` invoked by the UI for every state change:

- Mark read/unread → Nylas `PUT /messages/{id} { unread }`
- Star/flag → `PUT /messages/{id} { starred }`
- Move/label → `PUT /messages/{id} { folders: [...] }`
- Delete → `PUT` to Trash, second delete from Trash → `DELETE /messages/{id}`
- Send → `POST /messages/send` (provider writes to Sent automatically)
- Save draft → `POST /drafts` then `PUT /drafts/{id}`

Write pattern: **optimistic local update → call provider → reconcile via webhook**. If the provider call fails we revert and surface a toast.

### 4. Backfill & reconciliation

Replace `sync-inbox-full` with `sync-inbox-incremental`:

- First connect: pull all folders, then page through every folder using Nylas cursors (not just received_after).
- Subsequent runs: use the per-account `delta_cursor` Nylas returns so we only fetch changes since last sync. Runs every 5 min as a safety net in case webhooks are missed.
- One-time migration job to backfill `email_folders` and `email_message_folders` for existing accounts.

### 5. UI rebuild — Gmail-style three-pane

Replace the current `EmailInbox.tsx` (1,290 lines, flat list) with:

- **Left rail**: folder tree from `email_folders` with live unread counts (Postgres realtime subscription on `email_folders`)
- **Middle pane**: thread list for the selected folder, infinite scroll, search via Nylas search API for full-fidelity results
- **Right pane**: `EmailThreadView` with reply/forward/move/delete/star/label actions, all wired to `email-action-dispatcher`
- Keyboard shortcuts (`e` archive, `#` delete, `r` reply, `j/k` navigate) for Gmail muscle memory
- Drafts auto-save every 2s into Nylas drafts (so they show in Gmail/Outlook draft folder too)

### 6. Threading

Use `thread_id` from Nylas verbatim. Add a `email_threads` table with denormalized `subject`, `participants`, `last_message_at`, `unread`, `folder_ids[]` for fast list rendering — kept in sync via trigger when `emails` rows change.

### 7. Conflict & failure handling

- **Provider wins on conflict** (Gmail/Outlook is source of truth) — if both sides changed between syncs, the provider's `updated_at` overwrites local.
- **Action queue** in `email_pending_actions` so an outbound action survives an edge function cold-start; retried by the existing `process-email-queue` cron infra.
- **Webhook health monitor**: if no webhook event for an account in >15 min, trigger an incremental delta sync.

---

## Technical details

```text
┌────────────┐   webhook    ┌──────────────────┐
│ Gmail/MSFT │ ───────────► │ email-webhook    │ ──► emails / folders tables
│  (Nylas)   │              │ (idempotent)     │
└────────────┘              └──────────────────┘
       ▲                            ▲
       │ Nylas REST                 │ Postgres realtime
       │                            │
┌────────────────────────┐   ┌────────────────────┐
│ email-action-dispatcher│◄──│ EmailInbox UI      │
└────────────────────────┘   └────────────────────┘
```

**Provider field mapping**

| EventQuo                | Gmail            | Outlook          |
|-------------------------|------------------|------------------|
| folder type `inbox`     | label `INBOX`    | folder `inbox`   |
| folder type `sent`      | label `SENT`     | `sentitems`      |
| folder type `trash`     | `TRASH`          | `deleteditems`   |
| folder type `archive`   | (no label)       | `archive`        |
| `is_starred`            | label `STARRED`  | `flag.status`    |
| `is_read`               | `UNREAD` removed | `isRead`         |

Nylas v3 abstracts both, so we always call `folders` endpoints regardless of provider.

**Files added**
- `supabase/migrations/<ts>_email_folders.sql` — tables, indexes, RLS
- `supabase/functions/email-action-dispatcher/index.ts`
- `supabase/functions/sync-inbox-incremental/index.ts`
- `src/components/admin/inbox/FolderTree.tsx`
- `src/components/admin/inbox/ThreadList.tsx`
- `src/components/admin/inbox/ThreadPane.tsx`
- `src/hooks/useInboxFolders.ts`, `useThreadActions.ts`

**Files changed**
- `supabase/functions/email-webhook/index.ts` — full event coverage + folder events
- `src/components/admin/EmailInbox.tsx` — becomes the 3-pane shell
- `src/components/admin/EmailThreadView.tsx` — wire actions to dispatcher

---

## Phased rollout (so you ship value early)

1. **Folders read-only**: model + backfill + folder tree in UI. You see real Gmail folders with correct counts. (~1–2 days build)
2. **Bidirectional state**: read/unread, star, move, delete round-trip both ways. (~2 days)
3. **Sent & Drafts parity**: outgoing mail and drafts written via Nylas so they appear in Gmail Sent/Drafts natively. (~1 day)
4. **Search + threading polish**: server-side Nylas search, keyboard shortcuts, delta-sync watchdog. (~1 day)

After phase 2 it already "feels like Gmail." Phases 3–4 close the remaining gaps.

---

## Questions before I build

- **Scope**: Gmail only first, or Gmail + Outlook in the same phase? (Both work through Nylas, but Outlook has folder-not-label semantics worth testing separately.)
- **Trash behavior**: when a user clicks Delete in EventQuo, should it go to provider Trash (Gmail behavior, recoverable) or hard-delete? Recommend Trash.
- **Drafts**: do you want EventQuo's templates/AI writer to save drafts into Gmail Drafts so they're editable from the phone too? Recommend yes.
- **Phase 1 only or full plan**? I can ship phase 1 (folders visible, counts correct) as a single PR if you want immediate visible progress.
