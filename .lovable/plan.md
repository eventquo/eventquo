

# Plan: Universal "Use Your Own Form" — Webhook + Email, both with Start Sync

## The core insight

Your users will use a mix of form providers. Some support webhooks (better), some only send email (worse but unavoidable for legacy directories). The interface should make **both feel equally easy** with the same detect-then-map flow you already built.

Form providers fall into 3 buckets:

| Type | Examples | How they send data |
|---|---|---|
| **Webhook-native** | Jotform, Typeform, Google Forms, Tally, Fillout, HubSpot, Wufoo | POST JSON to a URL ✅ |
| **Email-only** | WeddingWire, The Knot, Zola, Honeybook inquiries, older directories | Send a notification email 📧 |
| **Zapier/Make middleman** | Anything via automation platforms | POST JSON to a URL ✅ |

You need both paths. So the answer isn't "ditch email" — it's "add webhook as the primary, keep email as the fallback."

## What the UI becomes

On `/admin/forms` → "Use Your Own Form", two side-by-side options:

```text
┌────────────────────────────────────┬────────────────────────────────────┐
│  🔗 Webhook (recommended)          │  📬 Email Forwarding               │
│  https://...functions/v1/lead-in   │  abc123@leads.eventquo.com         │
│  Key: ••••••••••• [Show] [Copy]    │                                    │
│                                    │                                    │
│  Best for: Jotform, Typeform,      │  Best for: WeddingWire, The Knot,  │
│  Google Forms, Tally, Zapier       │  Zola, Honeybook inquiries         │
│                                    │                                    │
│  [▶ Start Sync — Send Webhook]     │  [▶ Start Sync — Send Email]       │
└────────────────────────────────────┴────────────────────────────────────┘

Active form sources (mapped & live)
  • Wedding Wire (email)        12 leads this month   [⋯]
  • Jotform Wedding Inquiry     34 leads this month   [⋯]
  • The Knot (email)            8 leads this month    [⋯]
```

Both buttons launch the **same Start Sync wizard** — just listening on different channels.

## What I'll build

### 1. Unified intake function: `lead-intake`
Replaces the dual `webhook-lead` + `inbound-email` split with one smarter function that:
- Accepts both webhook POSTs (with API key) and email payloads (with inbound ID)
- Runs the same Start Sync sample-capture logic for both → users map fields the same way regardless of source
- Applies field mappings, source matching, and auto-tags identically

### 2. Webhook keys per form source
Today `webhook_keys` is one-key-per-org. Change it to one-key-per-form-source so each provider gets its own URL/key, can be revoked independently, and analytics work per-source.

### 3. Update Start Sync wizard to handle both channels
Same 4 steps. Step 1 shows the right instruction based on which button was clicked. Step 2 ("Listening…") polls `pending_form_samples` for samples of either type — extend that table with a `source_type` column so the wizard can show "Sample received via webhook" or "via email."

### 4. Provider-specific copy-paste setup guides
Below the webhook URL, a dropdown: **"Setup instructions for…"** with tailored 3-step guides for Jotform, Typeform, Google Forms (Apps Script), Zapier, and a generic curl example. This is what makes "any form source" feel easy.

### 5. Backwards compatibility
Keep `inbound-email` and `webhook-lead` deployed as thin forwarders to `lead-intake` so existing setups don't break.

## Migration (no breaking changes)

```sql
ALTER TABLE pending_form_samples
  ADD COLUMN source_type text DEFAULT 'email'
  CHECK (source_type IN ('email','webhook'));

ALTER TABLE webhook_keys
  ADD COLUMN form_source_id uuid REFERENCES form_sources(id) ON DELETE CASCADE;
```

## Files touched

**New:**
- `supabase/functions/lead-intake/index.ts` — unified intake handler
- `src/components/admin/forms/WebhookSourceCard.tsx` — webhook setup UI
- `src/components/admin/forms/ProviderSetupGuides.tsx` — per-provider snippets

**Edited:**
- `src/components/admin/forms/UseYourOwnForm.tsx` — two-column layout
- `src/components/admin/forms/StartSyncWizard.tsx` — channel-aware copy
- `supabase/functions/inbound-email/index.ts` — forward to `lead-intake`
- `supabase/functions/webhook-lead/index.ts` — forward to `lead-intake`

## What this gives your users

1. **Modern form builders** → webhook → instant, reliable, free, no DNS
2. **Wedding directories** → email → works once `leads.eventquo.com` MX is set up
3. **Zapier/Make users** → webhook → connects to literally anything
4. **Same Start Sync mapping experience** for all of them

## What this means for the WeddingWire / Resend question

You don't need a second Resend account. The email path still needs MX records on `leads.eventquo.com` for directories that only send email — but that's now **one of two options** instead of the only option. Most of your users (anyone using a modern form builder) will never touch DNS.

For your own Jotform testing right now: switch Jotform from email-forwarding to its native webhook integration and you'll have working leads in 2 minutes, no DNS required.

