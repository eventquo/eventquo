ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS form_border_color text DEFAULT NULL;
ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS form_border_width integer DEFAULT 0;