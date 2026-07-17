## ABC Preferred Landing Page

Public marketing page at `/abc-preferred` that converts wedding planners directly into paid EventQuo subscribers using a 65%-off-for-4-months intro (then 30% off for life via existing swap job).

### 1. Stripe setup

- Create a new promotion code **`ABCPREFERRED`** in Stripe, attached to the existing `ABC_WEBINAR_65_4MO` coupon (65% off for 4 months). `allow_promotion_codes` is already enabled on our payment links / checkout.
- No changes to existing coupons or the daily `swap-abc-discount` cron — subscriptions created here will still get the 30%-lifetime coupon after month 4, because the checkout tags them with `metadata.campaign = "abc_webinar"`.

### 2. Edge function

Reuse the existing `abc-webinar-checkout` function (public, no auth check, tags subscriptions for the lifetime swap). Add a small enhancement so it accepts an optional `promo_code` and forwards it to the Stripe Checkout session so `ABCPREFERRED` shows pre-applied at checkout.

### 3. New route: `/abc-preferred`

Add public route in `src/App.tsx` (outside admin/auth guards, matching pattern used by `/unsubscribe`, `/thank-you`).

New file: `src/pages/AbcPreferred.tsx`

Sections, top to bottom:

1. **Sticky header** — EventQuo wordmark left, "Claim Offer" button right → scrolls to plan picker.
2. **Hero** — full-width navy background, gold accents.
   - H1: "Big News: EventQuo is the Official Preferred CRM of the Association of Bridal Consultants"
   - Sub: "We know switching systems is hard, so we wanted to make it easy. Join the CRM built exclusively for wedding planners."
   - Offer chip: "Get 65% off your first 4 months"
   - Primary CTA: "Sign Up & Claim 65% Off" → scrolls to plan picker.
3. **Countdown bar** — sticky-feeling gold band directly under hero. Live JS countdown to **Sun Jul 19 2026 23:59 America/New_York**. Days / Hours / Minutes / Seconds. When it hits zero, it swaps to a "This offer has expired" message and hides the CTAs (or disables the checkout call).
4. **Promo code block** — bordered navy/gold "coupon" card with `ABCPREFERRED` in monospace, click-to-copy with toast confirmation. Copy: "Use this exact promo code at checkout to apply your discount."
5. **Value prop** — "Stop wrestling with software. Start designing unforgettable weddings." + 3 bullets from the brief. Small ABC logo lockup.
6. **Plan picker** — 3 cards (Starter / Professional / Business) with normal + discounted price shown. Each button calls `supabase.functions.invoke("abc-webinar-checkout", { body: { plan, promo_code: "ABCPREFERRED" } })` and redirects to the returned Stripe URL in the current tab. Note under buttons: "You'll create your EventQuo account after payment."
7. **Final CTA** — repeat headline, sub, "Sign Up Now" button (same checkout call, defaults to Professional or scrolls to picker — pick one, going with scroll for clarity).
8. **Footer** — `© 2026 EventQuo. All rights reserved.` + disclaimer: "Offer valid for new subscribers only. Expires Sunday July 19 at 11:59 PM EST."

### 4. Design system

- Deep navy `#0F1B3D`, ink `#0A0F26`, gold `#C9A84C`, cream `#F5F0E0`, white surfaces. Added as CSS variables in `src/index.css` scoped under a `.abc-theme` class so they don't leak into the admin app.
- Typography: Cormorant Garamond display for headlines, Inter for body — loaded via `<link>` inside the page component's Helmet (already used elsewhere).
- No purple/generic gradients. Motion via existing `framer-motion` for hero fade-in and countdown pulse.
- Fully responsive (mobile-first). Countdown collapses to two rows on small screens.
- Absolutely no "free trial" copy anywhere.

### 5. SEO

`<Helmet>` with:
- title: "EventQuo × ABC — 65% Off for Wedding Planners"
- meta description matching the offer
- `robots: index,follow`
- canonical `https://app.eventquo.com/abc-preferred`

### Technical details

- Files added: `src/pages/AbcPreferred.tsx`, small update to `src/App.tsx`, small tweak to `supabase/functions/abc-webinar-checkout/index.ts` (optional `promo_code` passthrough), CSS block appended to `src/index.css`.
- Stripe: one new promotion code created via the Stripe API tools — no product/price changes.
- No DB migrations. No new secrets.
- The countdown uses a fixed UTC timestamp (`2026-07-20T03:59:00Z` = Sun Jul 19 11:59 PM EST) so it's timezone-safe for all visitors.

### Out of scope

- Analytics/pixel events beyond what's already global.
- Auto-detecting ABC membership (per your earlier decision — anyone with the link gets the discount).
