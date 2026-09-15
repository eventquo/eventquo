# Fix the "New" tab and sidebar unread badge in Conversations

## What's wrong today

Verified in the code:

- The "New" tab builds its list from the same combined list as the other tabs, then keeps only items with unread messages. That list is limited: email only loads the 200 most recent messages and only when a mailbox is connected, voicemails and missed calls are never included, and the Received/Sent filter is still applied on top — so genuinely new items get dropped.
- Clicking a row in "New" tries to open the conversation inside the unified list instead of taking you to that channel.
- The sidebar red number for Conversations only counts web chat and platform support messages. Unread email, SMS and voicemail are not counted at all, so no badge appears for them.

## What will change

**1. One shared unread counter**

A single place that counts unread across every channel for the current organisation:

- Email: incoming, unread, not archived/trashed/drafts
- SMS: incoming and unread
- Web chat: client messages not yet read
- Platform support: replies not yet read
- Voicemail: not yet listened to

It updates live as new items arrive and is used by both the sidebar and the channel tabs, so the numbers always agree.

**2. Sidebar badge**

The red number on Conversations uses the combined total above, including email, SMS and voicemail.

**3. "New" becomes a jump-off list**

The New tab lists every unread item across all channels, newest first, each with a channel icon and a count. It ignores the Received/Sent filter. Tapping a row switches to that channel's tab and opens the right thread, phone number, chat or voicemail — nothing is rendered inline in New anymore. An empty state says you're all caught up.

## Technical notes

- New hook `src/hooks/useUnreadCounts.ts`: per-channel `head: true` count queries (emails, sms_log, chat_messages, support_messages, voicemails), org-scoped, with realtime subscriptions on those tables and a shared refresh.
- `src/components/admin/AdminLayout.tsx`: replace `unreadMessagesCount + unreadSupportCount` for the `messages` notifyKey with the hook's total (desktop nav and mobile grid).
- `src/pages/admin/AdminConversations.tsx`:
  - `counts` memo sourced from the hook rather than the truncated `conversations` array.
  - Unread items for the New tab fetched separately (not capped by the 200-email window) and skipped by the `directionFilter` block.
  - New row click sets `activeChannel` to the item's channel and sets `selectedConvo` / dialer sub-view (`voicemails`) accordingly; voicemail rows route to the Dialer tab's voicemail view.
- No schema changes; no delivery/email-sending code touched.
