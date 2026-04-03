ALTER TABLE public.event_guests
  ADD COLUMN IF NOT EXISTS plus_one_allowed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS plus_one_name text,
  ADD COLUMN IF NOT EXISTS plus_one_id uuid REFERENCES public.event_guests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS invited_by_id uuid REFERENCES public.event_guests(id) ON DELETE SET NULL;