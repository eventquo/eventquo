# Fix the Meta OAuth “No Authorization Code” loop

## What’s happening
The latest backend logs show Meta is still redirecting back with:

```text
error_code=1349048
error_message=Can't load URL: The domain of this URL isn't included in the app's domains...
```

So the real problem is still **Meta rejecting the redirect URL before issuing an authorization code**. The “No Authorization Code” message is only a fallback from our callback handler.

## What I found
- The callback source code already has the correct parsing for Meta-style `error_code` and `error_message` query params.
- The newest backend logs do **not** include those new fields in the logged object, which means the deployed callback is still effectively behaving like the old version or the running version hasn’t been refreshed yet.
- Your screenshot of **App Domains** looks correct for the domain-name format. Those entries should **not** include `https://`.
- This is being triggered from the published/custom-domain flow (`eventquo.com` referers show up in auth logs), so this is no longer just a preview-only issue.

## Plan
### 1. Deploy the updated callback function
- Redeploy `social-oauth-callback` so the live backend uses the version that understands `error_code` and `error_message`.
- Re-check the function logs immediately after deploy to confirm the new log shape is live.

### 2. Re-test on the published site only
- Trigger the Meta connection flow from `https://www.eventquo.com`.
- Confirm whether the user now gets Meta’s exact message surfaced in-app instead of “No Authorization Code”.

### 3. Inspect the exact OAuth URL we are sending to Meta
- Capture the generated OAuth URL from `manage-social-integration`.
- Verify the exact `client_id`, `redirect_uri`, and host being sent.
- Confirm the redirect URI is exactly the backend callback URL and that no alternate hostname is being introduced.

### 4. Narrow the remaining Meta configuration issue
If Meta still returns the same domain rejection after the redeploy, verify the app-side Meta config against the exact live URL being used:
- **App Domains** should contain only hostnames:
  - `eventquo.com`
  - `www.eventquo.com`
  - `wbidlizbdvoqneagxddb.supabase.co`
  - optionally `eventquo.lovable.app` if any published flow uses it
- **Valid OAuth Redirect URIs** must contain the full callback URL with `https://`:
  - `https://wbidlizbdvoqneagxddb.supabase.co/functions/v1/social-oauth-callback`
- Confirm there are no typos, whitespace issues, duplicate apps, or a different Meta app being used than the one tied to `META_APP_ID`.

### 5. If needed, add clearer diagnostics
If the rejection persists, improve the OAuth start/callback diagnostics so the app can display:
- the exact redirect URI sent to Meta
- the current Meta app ID in use (masked except last chars if needed)
- the raw Meta error code/message returned

## Expected result
After this, one of two things will happen:
1. The flow works and Meta returns a real authorization code.
2. The flow still fails, but we’ll see the precise Meta rejection in the UI and logs instead of the misleading fallback, which will let us fix the final dashboard setting quickly.

## Files involved
- `supabase/functions/social-oauth-callback/index.ts`
- `supabase/functions/manage-social-integration/index.ts`