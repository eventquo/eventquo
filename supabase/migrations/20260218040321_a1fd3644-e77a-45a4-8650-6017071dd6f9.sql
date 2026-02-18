-- Add admin-only card-on-file fields to clients table
ALTER TABLE public.clients
ADD COLUMN card_holder_name text,
ADD COLUMN card_number_encrypted text,
ADD COLUMN card_expiry text,
ADD COLUMN card_cvv_encrypted text;