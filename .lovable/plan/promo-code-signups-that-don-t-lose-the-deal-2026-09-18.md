# Promo code signups that don't lose the deal

Today a new signup gets 14 days free and only picks a plan later. If someone signs up on the
last day of a promo like AUTUMN22 (expires Sept 22), the code is dead by the time they are
asked to pay. This plan captures the promo at signup instead.

## How it will work

**1. Promo field at signup**
An optional "Promo code" box on the signup form. As soon as it is typed, we check it against
Stripe and show either "AUTUMN22 applied — 22% off" or "That code isn't valid or has expired."

**2. Pay now, trial as credit**
If a valid code is entered, right after the walkthrough the user goes straight to checkout with
the code applied and a 14-day free period built into the subscription. They enter card details,
are charged nothing for 14 days, and the discount applies to the first real invoice and every
invoice the coupon covers. The deal is locked the moment they sign up.

**3. Saved promo for anyone who doesn't pay right away**
If they close checkout or sign up without a code but the promo was on their link, the code is
stored on their account with a 30-day claim window from signup. During that window:
- A banner on the dashboard reads "Your AUTUMN22 discount is saved — claim it by Oct 18."
- Any checkout they start applies that discount automatically, even after the public code has
  expired in Stripe.
After 30 days the saved promo is dropped and normal pricing applies.

**4. Clear messaging**
Signup copy changes from "No credit card required" to, for promo signups, "Card required to lock
in your AUTUMN22 discount — nothing charged for 14 days." The trial banner shows the discounted
first-payment amount and date.

## Technical notes

- New `validate-promo-code` edge function: looks up the Stripe promotion code by name, returns
  `{ valid, percent_off, coupon_id, promotion_code_id, expires_at }`. Public, rate-limited.
- Migration on `organizations`: `promo_code text`, `promo_coupon_id text`,
  `promo_captured_at timestamptz`, `promo_claim_deadline timestamptz` (signup + 30 days).
  Written by `setup-account` from the promo passed through signup metadata / `?promo=` param.
- `create-checkout` changes:
  - Accept an optional `promoCode` from the caller; otherwise read the saved promo off the org.
  - Resolve to a **coupon id**, not the promotion code, so redemption still works after the
    public code expires. Coupon beats `allow_promotion_codes`; partner discounts still win over
    a saved promo (single discount per subscription).
  - When the org is still inside its 14-day trial and a promo is applied, set
    `subscription_data.trial_end` to the org's existing `trial_ends_at` so the remaining trial
    days carry over instead of restarting.
  - Skip the saved promo when `promo_claim_deadline` has passed; clear the columns.
- `Auth.tsx`: promo input + live validation, promo carried into signup metadata and into the
  post-wizard redirect so checkout opens right after onboarding.
- `AccountWizard.tsx` final step: if a promo is pending, the primary button is "Lock in your
  discount" (opens checkout) with a secondary "I'll do it later" link.
- `TrialBanner.tsx` / `PendingCheckoutBanner.tsx`: show the saved-promo claim deadline and the
  discounted first-payment amount.
- `check-subscription` already reports trial state; no change needed beyond the discounted
  amount surfacing from the Stripe subscription's discount object.
