
-- Add markup tracking to itinerary items
ALTER TABLE public.itinerary_items 
  ADD COLUMN markup_applied boolean NOT NULL DEFAULT false,
  ADD COLUMN markup_amount numeric DEFAULT null,
  ADD COLUMN markup_charged_at timestamptz DEFAULT null,
  ADD COLUMN markup_stripe_charge_id text DEFAULT null;

-- Add stripe customer ID to clients for card-on-file
ALTER TABLE public.clients
  ADD COLUMN stripe_customer_id text DEFAULT null,
  ADD COLUMN card_last4 text DEFAULT null,
  ADD COLUMN card_brand text DEFAULT null;
