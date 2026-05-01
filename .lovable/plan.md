## Problem

Pairing a TV from the admin settings returns a non-2xx error from the `tv-dashboard` edge function.

Root cause: in `supabase/functions/tv-dashboard/index.ts` the `pair_complete` action calls `userClient.auth.getClaims(...)` to verify the admin's JWT. That method does not exist on the supabase-js client version pinned here (`2.49.1`) — it throws, gets caught by the outer `try/catch`, and returns a 500. Every other edge function in the project uses the standard `supabase.auth.getUser(token)` pattern.

## Fix

In `supabase/functions/tv-dashboard/index.ts`, inside the `pair_complete` branch:

- Extract the bearer token from the `Authorization` header.
- Replace the `getClaims` call with `admin.auth.getUser(token)` (matching the rest of the codebase).
- Use `user.id` as the caller's user id for the `user_roles` lookup.
- Return `401` if the token is missing/invalid, `403` if the user is not an org admin.

No schema changes, no other actions touched. The TV-side flow (`pair_start`, `pair_poll`, `board_data`) already works without admin auth and stays the same.

## Files

- `supabase/functions/tv-dashboard/index.ts` — swap `getClaims` block for `auth.getUser(token)`.

After the fix, the admin-side "Pair a TV" form will succeed, the TV will pick up its device token on the next poll, and goal data will start streaming.