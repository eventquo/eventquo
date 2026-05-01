# Conversations Widget for Admin Dashboard

Add a new dashboard widget that surfaces the **5 most recent inbound communications** across all channels — email, SMS, and client portal chat — in a single unified list.

## What the user sees

A new card on the Admin Dashboard titled **"Recent Conversations"** with:
- A channel icon (envelope / message bubble / phone) per row, color-coded
- Sender name or address
- A short snippet of the message (subject for email, body for SMS/chat)
- Relative timestamp (e.g. "2h ago")
- An unread dot if the message hasn't been read
- Click a row → jump to the right place (Inbox for email, Messages for SMS, client chat for portal)
- "View All →" link in the header pointing to `/admin/inbox`

Filter chips at the top: **All · Email · SMS · Chat** so the user can narrow the channel without leaving the dashboard.

The widget appears in the same grid as Email Activity / Todos / AI Recap and is reorderable + removable through the existing Customize Dashboard flow.

## Data sources (inbound only)

| Channel | Table | Filter |
|---|---|---|
| Email | `emails` | `direction = 'inbound'`, scoped by `user_id` |
| SMS | `sms_log` | `direction = 'inbound'`, scoped by `org_id` |
| Chat | `chat_messages` | `sender_role = 'client'`, joined to `clients` of the org |

Each source is queried for the last ~10 rows, merged in memory, sorted by timestamp desc, and the top 5 are displayed.

## Technical details

**New component:** `src/components/admin/ConversationsWidget.tsx`
- Mirrors the structure of `EmailActivityWidget.tsx` (card chrome, filter chips, realtime channel)
- Fetches in parallel from the three tables, normalizes into a common `ConversationEntry` shape `{ id, channel, sender, snippet, timestamp, unread, link }`
- Subscribes to realtime `postgres_changes` on `emails`, `sms_log`, and `chat_messages` so new inbound items appear live
- Empty state: friendly "No recent conversations" message
- Uses `useOrgId()` for SMS/chat scoping and `auth.uid()` for emails (matching existing patterns)

**Dashboard integration:** `src/pages/admin/AdminDashboard.tsx`
- Import `ConversationsWidget`
- Add a new case `"conversations"` in the widget renderer switch (next to `email_activity` around line 422)
- Add `{ key: "conversations", ... }` to the default layout in `useDashboardLayout` so it ships visible by default for new users; existing users can add it via the "Add Widget" sheet

**Layout registry:** `src/hooks/useDashboardLayout.ts`
- Register the new widget key in the default card list and in the list of built-in (non-custom) widget keys so the customize dialog recognizes it.

No database changes, no edge functions, no migrations required — all three tables already have RLS scoping admins to their org.

## Out of scope

- Inline reply from the widget (click-through to existing inbox/messages instead)
- Voicemails, social DMs (no dedicated table today — can add later if a separate source emerges)
- Marking as read from the widget