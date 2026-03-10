ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS form_width_type text NOT NULL DEFAULT 'fixed';
ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS form_max_width integer NOT NULL DEFAULT 640;
ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS transparent_background boolean NOT NULL DEFAULT false;