ALTER TABLE public.newsletters
  ADD COLUMN IF NOT EXISTS daily_send_limit integer,
  ADD COLUMN IF NOT EXISTS pending_contact_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];