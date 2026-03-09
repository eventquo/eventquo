ALTER TABLE public.forms
  ADD COLUMN IF NOT EXISTS input_border_radius integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS button_color text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS form_padding integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS label_style text DEFAULT 'above';