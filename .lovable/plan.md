

## Auto-Build a 2-Column HTML Signature From Your Profile

### What you'll get

As you fill in your profile header (photo, name, title, company, phone, mobile, ext, email, website), EventQuo automatically renders a clean **2-column HTML email signature** — avatar on the left, contact details on the right, gold accent divider — exactly mirroring the card preview you already see at the top of My Account.

That same signature is then attachable in:
- **One-off emails** from a contact's page (the Include signature toggle)
- **Task Flow** email steps (the email builder's "Use my profile" button)

No more separate signature textbox. The profile *is* the signature.

### How it works

**1. New shared signature renderer** (`src/lib/buildProfileSignature.ts`)

A pure function that takes a profile row and returns email-safe HTML using inline styles + a `<table>` 2-column layout (the only reliable way to render columns in Gmail, Outlook, Apple Mail). Output mirrors the visual card on the My Account screenshot:

```text
┌──────┬──────────────────────────────┐
│      │ Hannah Coleman               │
│ [HC] │ Lead Coordinator             │
│      │ EVENTQUO                     │
│      │ ─                            │
│      │ ✉ eventquocrm@gmail.com      │
│      │ ☎ 250-470-2310               │
│      │ 🌐 eventquo.com              │
└──────┴──────────────────────────────┘
```

Avatar falls back to a circular initials chip (same accent color) when no photo is uploaded. Empty fields are silently skipped.

**2. Live HTML preview in My Account**

Replace the current "card" in the profile header section with the same renderer's output, so what you see in Settings is byte-for-byte what recipients see. Add a small "Copy HTML" button for power users. The footer line changes from *"Use the 'Use my profile' button…"* to *"This signature is automatically added to your emails when 'Include signature' is on."*

**3. One-off email composer (`AdminClientDetail.tsx`)**

- Stop reading `organizations.email_signature`. 
- Instead, load the current user's profile fields and call `buildProfileSignature(profile)` to get HTML.
- The toggle is enabled whenever the user has at least a name in their profile (no more permanently-greyed switch).
- The HTML is appended directly to the outgoing email body (already supports HTML).
- Toggle helper text: *"Auto-built from your profile — edit in My Account."*

**4. Email builder / Task Flows (`BlockEditor.tsx`)**

The existing **"Use my profile"** button stays, and continues to populate the editable signature block (`sigName`, `sigTitle`, etc.) so planners can still tweak per-template. No regression — power users keep flexibility, but defaults now match the canonical signature.

Optionally, add a second button **"Use full auto signature"** that drops in the full rendered HTML as a single locked block, so flow emails match one-off emails exactly.

**5. Cleanup**

- The org-level `email_signature` text field becomes legacy (kept in DB for back-compat, not surfaced anywhere new). 
- Remove `profiles.email_signature` from the previous Phase work — not needed anymore since the signature is derived from the profile fields themselves, not a separate stored string.
- Account Wizard: remove the "Craft your signature" textarea step (or keep it as an optional override). Recommend **removing** since it's redundant — the signature is built from earlier wizard steps automatically.

### Files touched

| File | Change |
|---|---|
| `src/lib/buildProfileSignature.ts` | **New** — pure HTML signature renderer |
| `src/pages/admin/AdminProfile.tsx` | Replace static card with `buildProfileSignature()` output; add Copy HTML button |
| `src/pages/admin/AdminClientDetail.tsx` | Load profile → build HTML signature; remove disabled-when-empty; update copy |
| `src/components/admin/email-builder/BlockEditor.tsx` | Add optional "Use full auto signature" button |
| `src/pages/AccountWizard.tsx` | Remove signature textarea step (replaced by auto-generation) |

### Out of scope

- The existing org-level `email_signature` column stays in the DB (so old templates don't break) but is no longer read.
- No new database columns — everything is derived from existing profile fields.
- Per-organization signature templating (different layouts) — can come later.

