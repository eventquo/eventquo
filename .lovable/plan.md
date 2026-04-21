

# Plan: Universal "Use Your Own Form" — UI Phase

The database and edge functions are done. Now to expose webhook + email as equal first-class options in the UI, with one-click setup guides for popular form providers.

## What changes in the UI

### 1. `UseYourOwnForm.tsx` — two-channel landing

Replace the single "inbound email" hero card with a two-column choice:

```text
┌───────────────────────────────────┬───────────────────────────────────┐
│  🔗 Webhook  (Recommended)        │  📬 Email Forwarding              │
│  Best for modern form builders.   │  Best for legacy directories.      │
│  Instant. No DNS. Free.           │  Works with any "notify by email". │
│                                   │                                    │
│  POST URL:                        │  Forward to:                       │
│  https://…/webhook-lead           │  abc123@leads.eventquo.com         │
│  [Copy URL]  [Copy Key]           │  [Copy]                            │
│                                   │                                    │
│  Works with: Jotform, Typeform,   │  Works with: WeddingWire, The      │
│  Google Forms, Tally, Zapier      │  Knot, Zola, Honeybook…            │
└───────────────────────────────────┴───────────────────────────────────┘
```

Both cards open the **same Start Sync wizard**, channel-aware.

### 2. New component: `WebhookSourceCard.tsx`

Renders the webhook column. Responsibilities:
- Reads/creates the org's `webhook_keys` row on first view (one shared key for the org, optional per-source override later)
- Show/hide API key with reveal button
- Copy URL (`{SUPABASE_URL}/functions/v1/webhook-lead`) and copy key
- Provider quickstart dropdown (see next)

### 3. New component: `ProviderSetupGuides.tsx`

Dropdown under the webhook card: **"Setup instructions for…"**
- **Jotform** — Settings → Integrations → Webhooks → paste URL + add `x-api-key` header
- **Typeform** — Connect → Webhooks → Add a webhook
- **Google Forms** — Apps Script snippet (3 lines, copy button)
- **Tally / Fillout / Wufoo** — generic webhook field
- **Zapier / Make** — "Webhooks by Zapier → POST"
- **cURL** — generic example

Each guide shows the user's actual URL + key inlined, plus a 3-step screenshot-style description.

### 4. `StartSyncWizard.tsx` — channel-aware

Add a `channel: 'email' | 'webhook'` prop (default `'email'`). Changes:
- **Step 2 (Instructions)**: if webhook, show "POST a test submission to your URL" with the webhook URL + key + `curl` snippet; if email, keep current copy
- **Step 3 (Listening)**: tweak label to "Listening on webhook URL" or "Listening on {email}"
- Polling and mapping logic (Step 4) work unchanged — `pending_form_samples.source_type` already distinguishes them, and `webhook-lead` already writes captured samples

### 5. Source list rows — channel badge

Each existing source row in the list grows a small pill:
- 🔗 Webhook source / 📬 Email source

Driven by inferring from any captured `source_type` or by an optional `webhook_keys.form_source_id` link.

## What does NOT change

- Database schema (already migrated last turn)
- `webhook-lead` edge function (already universal)
- `inbound-email` edge function
- `start-form-sync`, `apply-field-mapping` (channel-agnostic)
- The mapping table UI — same shape regardless of channel

## Files

**New**
- `src/components/admin/forms/WebhookSourceCard.tsx`
- `src/components/admin/forms/ProviderSetupGuides.tsx`

**Edited**
- `src/components/admin/forms/UseYourOwnForm.tsx` — two-column hero, channel badge on rows, pass `channel` to wizard
- `src/components/admin/forms/StartSyncWizard.tsx` — accept `channel` prop, swap copy on Steps 2 & 3

## After this ships

For your Jotform test today:
1. Open the new "Use Your Own Form" tab
2. Click the **Webhook** column's "Add Form Source" → name it "Jotform Test"
3. Click "Start Listening" → copy URL + API key shown
4. In Jotform: Settings → Integrations → Webhooks → paste URL → add header `x-api-key: <key>`
5. Submit your form once → fields appear in the wizard for mapping → Save

No DNS, no Resend, no waiting. Email path stays available for WeddingWire whenever you set up MX records on `leads.eventquo.com`.

