
-- Remove plaintext card columns from clients table (PCI-DSS violation)
ALTER TABLE public.clients DROP COLUMN IF EXISTS card_number_encrypted;
ALTER TABLE public.clients DROP COLUMN IF EXISTS card_cvv_encrypted;
ALTER TABLE public.clients DROP COLUMN IF EXISTS card_holder_name;
ALTER TABLE public.clients DROP COLUMN IF EXISTS card_expiry;

-- Remove plaintext card columns from trips table (PCI-DSS violation)
ALTER TABLE public.trips DROP COLUMN IF EXISTS card_number_encrypted;
ALTER TABLE public.trips DROP COLUMN IF EXISTS card_cvv_encrypted;
ALTER TABLE public.trips DROP COLUMN IF EXISTS card_holder_name;
ALTER TABLE public.trips DROP COLUMN IF EXISTS card_expiry;
