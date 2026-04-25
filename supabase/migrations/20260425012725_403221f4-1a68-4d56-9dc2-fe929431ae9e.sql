ALTER TABLE public.email_batch_recipients
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS emails_external_message_id_unique
  ON public.emails (external_message_id)
  WHERE external_message_id IS NOT NULL;