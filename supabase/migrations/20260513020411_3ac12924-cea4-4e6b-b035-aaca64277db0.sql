ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS lead_source text,
  ADD COLUMN IF NOT EXISTS primary_contact text;