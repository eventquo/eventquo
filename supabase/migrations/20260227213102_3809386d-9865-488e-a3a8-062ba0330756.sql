
-- Add new profile fields for invoice footer
ALTER TABLE public.profiles ADD COLUMN first_name text;
ALTER TABLE public.profiles ADD COLUMN last_name text;
ALTER TABLE public.profiles ADD COLUMN address text;
ALTER TABLE public.profiles ADD COLUMN website text;
ALTER TABLE public.profiles ADD COLUMN company_slogan text;
