ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS button_icon text DEFAULT null;
ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS button_hover_animation text DEFAULT 'none';
ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS show_top_bar boolean DEFAULT true;