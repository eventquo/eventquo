ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS promo_code text,
  ADD COLUMN IF NOT EXISTS promo_coupon_id text,
  ADD COLUMN IF NOT EXISTS promo_percent_off numeric,
  ADD COLUMN IF NOT EXISTS promo_captured_at timestamptz,
  ADD COLUMN IF NOT EXISTS promo_claim_deadline timestamptz;