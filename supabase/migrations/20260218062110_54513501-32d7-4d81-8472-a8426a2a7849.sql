
-- Add new columns to vendors table
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS longitude double precision;
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS hours text;
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS google_rating numeric;
