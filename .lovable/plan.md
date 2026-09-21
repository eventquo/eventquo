# Go offline automatically when the computer is idle

Right now the app keeps saying you're available as long as the tab is open, even if you walked away hours ago. This adds an inactivity timer so the chat icons stop showing you as online when nobody is actually at the computer.

## How it will work

- While you're using the computer (mouse, keyboard, scroll, touch), you stay online as normal.
- After your chosen stretch of no activity, your status stops refreshing and you drop off as available within about a minute. Visitors then see the away message and the chat bubble goes back to navy; the in-app "We're online to help" pill disappears.
- A background or minimized window still counts as online until that idle time runs out, as requested.
- The moment you move the mouse or type again, you come back online automatically — unless you set yourself to Away by hand, in which case the manual switch is respected and nothing changes it.
- Each person picks their own timeout in their profile settings: 5, 10, 15, 30, or 60 minutes, plus a "Never (stay online while the app is open)" option that keeps today's behaviour.

## Where you set it

In Settings > My Profile, a new "Live chat availability" section with a dropdown: "Show me as away after ... of inactivity". Default 15 minutes. The choice is saved to your account so it applies on any computer you sign in from.

## Technical notes

- Migration: add `chat_idle_minutes integer` (nullable, null = never) to `profiles`; existing rows default to 15 via a backfill and column default.
- `src/hooks/useChatPresence.ts`: track `lastActivityRef` from throttled `mousemove`, `keydown`, `pointerdown`, `scroll`, `touchstart`, and `visibilitychange` listeners on `window`/`document`. The heartbeat skips its `chat_presence` upsert when `Date.now() - lastActivity > idleMinutes * 60_000`, so the row's `last_seen_at` goes stale and the existing server-side staleness window in `guest-chat` / availability queries drops the person automatically — no change needed to the availability logic itself.
- On the transition into idle, also issue a one-shot delete of the user's `chat_presence` row (same REST call already used by `pagehide`) so the drop-off is immediate rather than waiting for the staleness window.
- On the transition back to active, resume beating immediately, but only when `statusRef.current === "available"` (manual Away untouched).
- The hook reads `chat_idle_minutes` from `profiles` alongside the existing `manual_status` load; if null, idle detection is disabled.
- `src/pages/admin/AdminProfile.tsx`: add the select, saving to `profiles.chat_idle_minutes` with the existing upsert pattern.
