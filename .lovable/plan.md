

# Plan: Inbound `@leads.eventquo.com` via Cloudflare Email Routing + Email Worker

## How this actually works

Cloudflare Email Routing on its own can **only forward emails to another mailbox** — it cannot POST to a webhook. To get email into our `inbound-email` edge function, we use Cloudflare's **Email Workers** feature: a tiny serverless function (~40 lines of JavaScript) that catches every email sent to `*@leads.eventquo.com`, parses it, and POSTs it to our edge function.

100% free — Email Routing is free, and Workers' free tier (100k requests/day) covers this many times over. No third-party service.

```text
[directory sends email]
        │
        ▼
[Cloudflare MX on leads.eventquo.com]
        │
        ▼
[Email Worker: parses MIME, POSTs JSON]
        │
        ▼
[supabase /functions/v1/inbound-email]
        │
        ▼
[contact created OR sample captured for the wizard]
```

## What you do in Cloudflare (one-time, ~10 min)

### 1. Enable Email Routing on `eventquo.com`
- Cloudflare → `eventquo.com` → **Email** → **Email Routing** → Enable
- Cloudflare auto-suggests MX + TXT records — confirm

### 2. Add `leads.eventquo.com` as a routable subdomain
- Same Email Routing UI → **Add destination** → enter `leads.eventquo.com` → confirm the auto-added MX records for the subdomain
- This isolates inbound parsing to the `leads.` subdomain only — your future `hello@eventquo.com` etc. stay independent

### 3. Create the Email Worker
- Cloudflare → **Workers & Pages** → **Create** → **Hello World** → name it `eventquo-inbound-email`
- Replace its code with the snippet I'll paste in chat after approval (~40 lines, lives in your Cloudflare account, NOT in our repo)
- Add Worker environment variables:
  - `SUPABASE_INBOUND_URL` = `https://wbidlizbdvoqneagxddb.supabase.co/functions/v1/inbound-email`
  - `INBOUND_SHARED_SECRET` = (long random string I'll generate)
- Deploy

### 4. Bind the Worker to inbound mail
- `eventquo.com` → **Email** → **Email Routing** → **Routing rules** → **Custom address**
- Pattern: `*@leads.eventquo.com` → Action: **Send to a Worker** → pick `eventquo-inbound-email` → save

### 5. Verify
Send a test email from your phone to any `xyz@leads.eventquo.com` — the Cloudflare Worker dashboard shows live request logs within seconds.

## What I'll change in code

### `supabase/functions/inbound-email/index.ts`
1. **Shared-secret check** — verify `x-eq-secret` header matches an env var so only your Cloudflare Worker can post (defense in depth)
2. **Cloudflare Worker payload shape** — accept the normalized JSON the Worker sends: `{ to, from, subject, text, html, headers }`. Add these to `extractInboundId`, `extractBody`, `extractSender`
3. **Sample-capture parity with `webhook-lead`** — minor tightening so wizard Step 3 listening behaves identically for email and webhook channels

Purely additive — existing Postmark/Mailgun/SendGrid shapes still work.

### `src/components/admin/forms/UseYourOwnForm.tsx`
- Copy update on the Email card: *"Forward leads from any directory (WeddingWire, The Knot, Zola) to your unique address. Powered by your own domain — no third-party email parser required."*
- Small "Active" pill on the Email column header

### Secret to add in Lovable Cloud
- `INBOUND_SHARED_SECRET` — same value as in the Cloudflare Worker. I'll prompt you for this during implementation.

## Untouched
- `webhook-lead` (Jotform keeps working)
- `apply-field-mapping`, `start-form-sync`
- `form_sources`, `webhook_keys`, `pending_form_samples` tables
- `notify.eventquo.com` Lovable Emails (outbound, separate — see footnote)

## Test plan
1. Finish Cloudflare steps 1–4 above
2. `/admin/forms` → Use Your Own Form → **Email** column → **Add Form Source** → "WeddingWire Test"
3. Click **Start Listening**
4. From your phone email to `<your-6-char-inbound-id>@leads.eventquo.com`:
   ```
   First Name: Sarah
   Last Name: Test
   Email: sarah@example.com
   Phone: 555-1234
   Event Date: 2026-08-15
   ```
5. Wizard Step 3 detects it within ~10s → map labels → save
6. Next matching email becomes a real contact with auto-tags applied

## Footnote: `notify.eventquo.com` is Drifted (separate issue)
Lovable Emails outbound (auth/transactional) shows **Drifted** — DNS no longer matches. Unrelated to inbound. After this ships, I can surface the expected records so you can re-add them in Cloudflare DNS and re-verify.

## Files I'll edit
- `supabase/functions/inbound-email/index.ts` — Worker payload support + shared-secret + sample-capture parity
- `src/components/admin/forms/UseYourOwnForm.tsx` — copy + status pill

## What you'll get from me in chat (not in repo)
- The full Cloudflare Email Worker JS code to paste into Cloudflare's editor
- A randomly generated `INBOUND_SHARED_SECRET` for both Cloudflare Worker env AND Lovable Cloud secrets

