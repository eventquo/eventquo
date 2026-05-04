ALTER TABLE public.block_events
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'drafting';