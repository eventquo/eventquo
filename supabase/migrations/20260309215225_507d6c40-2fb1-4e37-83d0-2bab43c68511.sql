ALTER TABLE public.forms
  ADD COLUMN IF NOT EXISTS font_family text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS background_color text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS border_radius integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS button_style text DEFAULT 'filled';