
-- Add manual card fields to clients table
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS card_holder_name text,
  ADD COLUMN IF NOT EXISTS card_number_encrypted text,
  ADD COLUMN IF NOT EXISTS card_expiry text,
  ADD COLUMN IF NOT EXISTS card_cvv_encrypted text;

-- Migrate existing card data from trips to their primary clients
UPDATE public.clients c
SET
  card_holder_name = t.card_holder_name,
  card_number_encrypted = t.card_number_encrypted,
  card_expiry = t.card_expiry,
  card_cvv_encrypted = t.card_cvv_encrypted
FROM public.trips t
WHERE t.client_id = c.id
  AND t.card_number_encrypted IS NOT NULL
  AND c.card_number_encrypted IS NULL;
