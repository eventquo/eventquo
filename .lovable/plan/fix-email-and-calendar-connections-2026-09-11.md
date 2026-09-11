# Fix email and calendar connections

## What will change
- Standardize email and calendar connection returns on the current EventQuo app domain so users do not land on a blank or signed-out page.
- Replace fragile popup-only completion with a clear success/error page and a reliable return-to-settings action.
- Show detailed connection errors instead of the generic “failed to start” message.
- Rename and explain the generic webmail option so Yahoo, Zoho, AOL, private-domain, and other IMAP accounts are discoverable.
- Keep Gmail, Outlook, and iCloud behavior intact.

## Google trust warning
- The code can prevent blank pages and lost return navigation.
- Removing Google’s “unverified app” warning still requires verification of EventQuo’s Google OAuth consent screen for the requested Gmail and Calendar permissions.

## Technical details
- Use the request origin only when it is an approved EventQuo or Lovable preview origin; otherwise fall back to `https://app.eventquo.com`.
- Carry that validated return origin inside signed OAuth state for calendar and email callbacks.
- Sign the email OAuth state rather than trusting unsigned user/provider values.
- Return provider denials and token failures to the app’s callback page with readable messages.
- Deploy the changed connection functions and verify desktop and mobile connection screens.
