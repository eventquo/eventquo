ALTER TABLE public.newsletters
  ADD COLUMN IF NOT EXISTS slow_send_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS slow_send_hours NUMERIC;

ALTER TABLE public.email_batches
  ADD COLUMN IF NOT EXISTS throttle_hours NUMERIC;