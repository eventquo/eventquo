ALTER TABLE public.organizations
ADD COLUMN IF NOT EXISTS automated_emails_paused boolean NOT NULL DEFAULT false;