
## Goal
Add a "QuoAI" button in the Email Template Builder toolbar that opens a dialog to generate a full branded email template (3 Quos), using the org's brand identity (logo, colors, fonts) and a chosen email type + style.

## UX

Placement: In `EmailBuilder.tsx` top toolbar, next to Preview/Save — a purple/blue gradient button with `Sparkles` icon, "QuoAI (3)" label, matching the existing AI visual language.

Dialog fields:
- **Email Type** (select): Promotional, Informational / Newsletter, Announcement, Event Invitation, Follow-Up, Thank You, Seasonal / Holiday
- **Style** (select): Clean & Minimal, Bold & Modern, Elegant & Editorial, Playful & Colorful, Corporate / Professional
- **Subject line** (short input, optional — AI fills if blank)
- **Prompt / details** (textarea): what the email should say, CTA, audience
- Footer: "Uses 3 Quos" + Generate button

On Generate → deduct 3 quos via `useQuos.deductQuos('ai_email_builder', 3)` → call new edge function → replace `template` (rows + globalStyles) and `subject` in the builder. Confirm overwrite if the canvas is non-empty.

## Branding source

Pull once at dialog open from `org_brand_identities` for the current org (fallback to `organizations` fields):
- Primary logo URL → forced as first row (logo block, centered, ~180px)
- Brand colors (primary/accent/background/text) → passed to AI + used in `globalStyles`
- Brand fonts if present → mapped to nearest `EMAIL_SAFE_FONTS` value
- Footer row auto-added with company name, address, unsubscribe token

If the org has multiple brand identities, use the one tied to the current persona/QuoMode (via `useEventBrand` pattern); if none, use the default org brand.

## Backend

New edge function `ai-generate-email-template`:
- Input: `{ email_type, style, subject_hint, prompt, brand: { logo_url, colors, fonts, company_name, website } }`
- Uses Lovable AI Gateway with `google/gemini-3-flash-preview` and AI SDK `Output.object` to return a strict `EmailTemplateData` JSON (rows/columns/blocks/globalStyles) matching `src/components/admin/email-builder/types.ts`.
- System prompt: enforce logo-first row, brand colors, chosen style guidelines, email-safe fonts, 1–3 column layouts only, include a clear CTA button for Promotional/Announcement/Invitation types, footer row last.
- Schema kept small (no min/max/enum on colors) with post-parse validation; on `NoObjectGeneratedError` fall back to parsing `error.text`.
- Register in `supabase/config.toml` with `verify_jwt = false` (matches other AI functions) and validate `org_id` server-side.

Quo deduction happens on the client via `deductQuos` before invoking the function (mirrors `AiEmailWriterDialog`). No refund on failure — surface toast so user retries.

## Files

- `src/components/admin/email-builder/EmailBuilder.tsx` — add toolbar button + dialog state, wire result into `setTemplate` and `setSubject`.
- `src/components/admin/email-builder/AiTemplateGeneratorDialog.tsx` — new dialog component.
- `src/hooks/useOrgBrand.ts` — new small hook to fetch active org brand identity (or reuse `useEventBrand` logic if already covers non-event context).
- `supabase/functions/ai-generate-email-template/index.ts` — new edge function.
- `supabase/config.toml` — register function.

## Out of scope

- Editing generated blocks with AI inline (per-block regenerate).
- Image generation for hero images — logo only for now.
- Saving type/style back to the template record.
