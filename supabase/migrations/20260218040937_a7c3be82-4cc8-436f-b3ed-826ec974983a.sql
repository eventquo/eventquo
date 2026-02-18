-- Add manual card fields to trips table
ALTER TABLE public.trips
ADD COLUMN card_holder_name text,
ADD COLUMN card_number_encrypted text,
ADD COLUMN card_expiry text,
ADD COLUMN card_cvv_encrypted text;

-- Remove manual card fields from clients table
ALTER TABLE public.clients
DROP COLUMN IF EXISTS card_holder_name,
DROP COLUMN IF EXISTS card_number_encrypted,
DROP COLUMN IF EXISTS card_expiry,
DROP COLUMN IF EXISTS card_cvv_encrypted;