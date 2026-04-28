## The Issue

Your auth email domain is currently registered as **`notify.notify.eventquo.com`** (a typo / double prefix) and is stuck in `Pending` — DNS will never verify because that hostname doesn't exist in your Cloudflare zone. Meanwhile, default Lovable auth emails are still going out (which is why some emails work), but your custom branded `notifications@eventquo.com` flow is broken.

Your `leads.eventquo.com` (Cloudflare-managed) is unrelated and fine. Auth emails should NOT go through Cloudflare — they need to go through Lovable's nameservers on a delegated subdomain.

## The Plan

### 1. Remove the broken domain
Delete `notify.notify.eventquo.com` from Cloud → Emails → Manage Domains.

### 2. Re-add the correct domain
Re-run the email setup with `notify.eventquo.com` (single `notify.`). This generates fresh NS records (e.g. `ns3.lovable.cloud` / `ns4.lovable.cloud`).

### 3. Clean Cloudflare DNS for `notify.eventquo.com`
In your Cloudflare DNS for `eventquo.com`, you confirmed there are existing records for `notify`. **Remove all of them** — any `A`, `CNAME`, `MX`, `TXT`, or old `NS` records on `notify.eventquo.com`. They will conflict with the NS delegation.

### 4. Add the new NS records in Cloudflare
Add the two NS records Lovable provides for `notify`:
- Type: `NS`, Name: `notify`, Content: `ns3.lovable.cloud`
- Type: `NS`, Name: `notify`, Content: `ns4.lovable.cloud`

**Critical Cloudflare gotcha:** NS records cannot be proxied. Cloudflare automatically forces them to "DNS only" — confirm the cloud icon stays grey, never orange. Don't add any other records on `notify` after this — Lovable's nameservers handle everything for that subdomain.

### 5. Wait for DNS verification
Cloudflare propagates fast (usually minutes). Lovable auto-detects and flips the domain to Active, then your custom branded auth emails (`EventQuo <notifications@eventquo.com>`) resume sending. Default Lovable auth emails continue in the meantime — there's no downtime.

### 6. Verify `leads.eventquo.com` is untouched
Different subdomain, different DNS records, no conflict. Stays exactly as-is.

## What I'll Do When You Approve

1. Trigger the email domain setup dialog so you can re-add `notify.eventquo.com` correctly.
2. Surface the exact NS records you need to paste into Cloudflare.
3. Once you've cleaned the old `notify` records and added the NS records, monitor Cloud → Emails for verification to flip to Active.

## What You'll Need to Do in Cloudflare

- Delete every existing record on `notify.eventquo.com`
- Add the two `NS` records Lovable provides (DNS only / grey cloud)
- That's it — no SPF/DKIM/MX needed, Lovable's nameservers handle them

## Why This Won't Break `leads.eventquo.com`

Cloudflare DNS works subdomain-by-subdomain. Delegating `notify.eventquo.com` to Lovable's nameservers only affects queries for `notify.*` — `leads.eventquo.com`, `eventquo.com`, `www.eventquo.com`, and every other subdomain stay fully under Cloudflare's control.