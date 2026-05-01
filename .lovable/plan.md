# Fix Meta (Messenger / IG / WhatsApp) OAuth Connection

## What's actually broken

The Meta dashboard config in your screenshot is correct. The failure is in our callback edge function `social-oauth-callback`. Edge function logs show:

```
TypeError: Invalid URL: 'www.eventquo.com/admin/settings?section=connections&social_error=Missing%20authorization%20code'
```

Two problems:
1. The `APP_URL` secret is stored as `www.eventquo.com` (no `https://` scheme), so `Response.redirect(...)` crashes — you never get bounced back to settings, and you never see the real Meta error.
2. Because of the crash, the actual Meta failure reason (likely an app-mode / permission issue) is being masked.

## Fix

### 1. Harden `supabase/functions/social-oauth-callback/index.ts`
- Normalize `APP_URL` at the top of the function: if it doesn't start with `http://` or `https://`, prepend `https://`. Also strip any trailing slash.
- Wrap the entire handler in a try/catch that always returns a valid redirect (or a plain text 400 if even `APP_URL` is unusable) so we never crash the function.
- Log the full incoming query string at the start of the handler so we can see exactly what Meta is sending back (code, error, error_reason, error_description).

### 2. Update the `APP_URL` secret
Change `APP_URL` from `www.eventquo.com` to `https://www.eventquo.com` (no trailing slash). I'll do this via the secrets tool once you approve.

### 3. Re-test and read the real error
After the fix, click Connect again. One of two things happens:
- It works — done.
- It fails — but this time you'll be redirected back to settings with a toast showing Meta's actual error message (e.g. "App not active", "permission not approved", "user not a tester", etc.). I'll then read the edge function logs to see the full payload and tell you the exact next step in Meta.

## Likely follow-up (after we can see the real error)

Based on the scopes we're requesting (`pages_messaging`, `instagram_manage_messages`, `whatsapp_business_messaging`, etc.), Meta typically requires:
- The Facebook account doing the connecting must be listed under **App roles → Roles** (Admin, Developer, or Tester) while the app is in Development mode, OR the app must be in Live mode with those permissions submitted for App Review.
- For Instagram: the IG account must be a Business/Creator account linked to a Facebook Page.
- For WhatsApp: a WhatsApp Business Account must be created in Meta Business Manager and linked to the app.

We'll know which of these applies as soon as the redirect stops crashing.

## Files touched
- `supabase/functions/social-oauth-callback/index.ts` — normalize `APP_URL`, add try/catch, log query params
- `APP_URL` secret — update value to include `https://`
