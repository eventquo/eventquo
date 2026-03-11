
-- Connected email accounts table
CREATE TABLE public.connected_email_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  account_id text NOT NULL,
  provider_name text NOT NULL CHECK (provider_name IN ('google', 'microsoft')),
  access_token text NOT NULL,
  refresh_token text,
  email_address text,
  display_name text,
  is_active boolean NOT NULL DEFAULT true,
  last_sync_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Emails table
CREATE TABLE public.emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  account_id uuid REFERENCES public.connected_email_accounts(id) ON DELETE CASCADE,
  external_message_id text,
  thread_id text,
  subject text,
  body text,
  sender text NOT NULL,
  recipient text NOT NULL,
  cc text,
  bcc text,
  direction text NOT NULL DEFAULT 'inbound' CHECK (direction IN ('inbound', 'outbound')),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  trip_id uuid REFERENCES public.trips(id) ON DELETE SET NULL,
  opens_count integer NOT NULL DEFAULT 0,
  clicks_count integer NOT NULL DEFAULT 0,
  last_opened_at timestamptz,
  last_clicked_at timestamptz,
  sent_at timestamptz,
  received_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_emails_user_id ON public.emails(user_id);
CREATE INDEX idx_emails_client_id ON public.emails(client_id);
CREATE INDEX idx_emails_thread_id ON public.emails(thread_id);
CREATE INDEX idx_emails_external_message_id ON public.emails(external_message_id);
CREATE INDEX idx_connected_email_accounts_user_id ON public.connected_email_accounts(user_id);

-- RLS on connected_email_accounts
ALTER TABLE public.connected_email_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own email accounts"
ON public.connected_email_accounts
FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- RLS on emails
ALTER TABLE public.emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own emails"
ON public.emails
FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- Service role needs full access for webhooks
CREATE POLICY "Service role manages all emails"
ON public.emails
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

CREATE POLICY "Service role manages all email accounts"
ON public.connected_email_accounts
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- Updated_at triggers
CREATE TRIGGER update_connected_email_accounts_updated_at
  BEFORE UPDATE ON public.connected_email_accounts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_emails_updated_at
  BEFORE UPDATE ON public.emails
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
