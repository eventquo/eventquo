
-- Add bounce tracking to emails table
ALTER TABLE public.emails
  ADD COLUMN IF NOT EXISTS bounce_type text,
  ADD COLUMN IF NOT EXISTS bounce_reason text,
  ADD COLUMN IF NOT EXISTS bounced_at timestamptz;

-- Add email deliverability status to clients table
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS email_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS email_bounced_at timestamptz;

-- Index for quick bounce filtering
CREATE INDEX IF NOT EXISTS idx_clients_email_status ON public.clients (email_status) WHERE email_status != 'active';
