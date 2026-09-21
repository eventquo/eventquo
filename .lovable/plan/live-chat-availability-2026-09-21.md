# Live chat availability

Show website visitors exactly who from your team is around right now, based on whether the app is actually open in someone's browser.

## How availability works

- While a team member has EventQuo open in a browser tab and is signed in, the app quietly checks in every 30 seconds.
- If they close the tab, close the browser, sign out, or their computer sleeps, the check-ins stop and they drop off the available list within about a minute.
- Switching to another tab keeps them available; only closing/logging out removes them.
- No manual "log out of chat" needed, and no risk of appearing available after you leave.

## What visitors see

- Someone available: green dot with names and photos, e.g. "Chris and Sara are available now" (up to 3 names, then "+2 more").
- Nobody available: grey dot with "We're away right now — leave a message and we'll reply by email." The chat still opens and messages are still saved and emailed to the team exactly as today.
- The status refreshes on its own while the chat window is open.

## Available / Away switch

- A small Available / Away control in the admin header area (profile menu) lets a signed-in team member hide from live chat while still using the app.
- Set to Away, they never show as available; set back to Available, they show again immediately.
- The setting is remembered per person and resets to Available on a new sign-in.

## Technical notes

- New table `chat_presence` (org_id, user_id, last_seen_at, manual_status, updated_at) with unique (org_id, user_id); GRANTs for authenticated/service_role; RLS lets a user upsert/read their own row and admins read their org's rows.
- New hook `useChatPresence` mounted in `AdminLayout`: upserts a heartbeat every 30s, plus an immediate beat on mount, tab focus, and visibility change; `visibilitychange`/`pagehide` best-effort clears the row on unload. Signing out removes the row.
- Availability is computed server-side, not client-side: `guest-chat` gains an `get_availability` action returning profiles where `last_seen_at > now() - 90 seconds` and `manual_status = 'available'`, with first name + avatar only (no emails), scoped to the requested `org_id`.
- `ChatBubble` / `ChatWindow` call `get_availability` on open and poll every 45s, rendering the presence header; offline state keeps the existing lead-form and message flow unchanged.
- Profile menu gets the Available/Away toggle writing `manual_status` on the same row (uses the existing Switch component).
- A daily cleanup in the existing cron sweeps rows older than 24 hours.
