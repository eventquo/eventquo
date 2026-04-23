

## Fix: Per-User Email Signatures + Editable in My Account

### The two problems

1. **Toggle won't turn on** — the composer's "Include email signature" switch is disabled whenever the signature field is empty. Today the signature lives on the **organization** record and is only ever written during the one-time Account Wizard. If you skipped it (or want to change it), there's no way to edit it, so the toggle stays greyed out forever.

2. **Wrong owner** — you want each team member's signature to be *their own*, pulled from their **My Account** profile. Today every user on the same org shares one signature.

### The fix

**1. Move `email_signature` from the org to the user's profile**

Add an `email_signature` column to the `profiles` table. Each admin/team member gets their own. The org-level field stays for backwards compatibility but is no longer the source of truth for one-off emails.

**2. Add a Signature editor to My Account** (`Settings → My Account`)

In the existing "Email Sending Defaults" card on `AdminProfile.tsx`, add right above the "Always include my email signature" toggle:

- A multi-line **Email Signature** rich-text field (textarea, 5-6 rows)
- Helper text: *"This is appended to the bottom of one-off emails you send from a contact's page. Each team member has their own."*
- A small live preview underneath (same style as the Account Wizard step)
- Saves with the existing **Save Changes** button (no new save button)

**3. Update the email composer (`AdminClientDetail.tsx`)**

- Load signature from `profiles.email_signature` (the current user's), not `organizations.email_signature`.
- Fall back to the org's `email_signature` if the user hasn't set their own yet (smooth migration).
- Remove the "disabled when empty" condition on the toggle — instead, when there's no signature, show inline helper text *"You haven't set a signature yet — add one in My Account"* with a link.
- Update the helper text on the toggle from *"Add a signature in your account wizard to enable"* → *"Manage your signature in My Account"*.

**4. (Optional) Backfill**

In the migration, for each existing user, copy their org's `email_signature` into their `profiles.email_signature` if their personal one is null. So nobody loses what they already have.

### Files touched

| File | Change |
|---|---|
| New migration | Add `email_signature text` column to `profiles`; backfill from org |
| `src/pages/admin/AdminProfile.tsx` | Load + save `email_signature`; add textarea + preview in "Email Sending Defaults" card |
| `src/pages/admin/AdminClientDetail.tsx` | Read signature from profile (fallback to org); remove disabled-when-empty; update helper copy + add link to My Account |

### What stays the same

- The Account Wizard still asks for a signature on first run — it will now write to **both** the org and the new user's profile, so existing onboarding flow is unchanged.
- The "Always include my email signature" toggle in My Account — already wired up — keeps working as-is.
- The "Use my profile" button in the email *builder* (separate templates feature) — out of scope, untouched.

