
-- Twilio connections per org (deny-all RLS like org_stripe_keys - only accessible via service role in edge functions)
CREATE TABLE public.org_twilio_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  account_sid text NOT NULL,
  auth_token text NOT NULL,
  account_name text,
  phone_number text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(org_id)
);

ALTER TABLE public.org_twilio_connections ENABLE ROW LEVEL SECURITY;

-- Deny all direct client access - only edge functions with service role can access
CREATE POLICY "deny_all" ON public.org_twilio_connections FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- SMS automations
CREATE TABLE public.sms_automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  trigger_type text NOT NULL,
  trigger_config jsonb DEFAULT '{}'::jsonb,
  template_body text NOT NULL,
  from_number text,
  is_active boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.sms_automations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own sms automations"
ON public.sms_automations FOR ALL TO authenticated
USING (org_id = public.get_user_org_id())
WITH CHECK (org_id = public.get_user_org_id());

-- SMS log
CREATE TABLE public.sms_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  to_number text NOT NULL,
  from_number text,
  body text NOT NULL,
  status text DEFAULT 'queued',
  twilio_sid text,
  direction text DEFAULT 'outbound',
  automation_id uuid REFERENCES public.sms_automations(id),
  client_id uuid REFERENCES public.clients(id),
  trip_id uuid REFERENCES public.trips(id),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.sms_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view own sms log"
ON public.sms_log FOR ALL TO authenticated
USING (org_id = public.get_user_org_id())
WITH CHECK (org_id = public.get_user_org_id());

-- Call log
CREATE TABLE public.call_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  to_number text NOT NULL,
  from_number text,
  status text DEFAULT 'initiated',
  twilio_sid text,
  duration integer,
  client_id uuid REFERENCES public.clients(id),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.call_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view own call log"
ON public.call_log FOR ALL TO authenticated
USING (org_id = public.get_user_org_id())
WITH CHECK (org_id = public.get_user_org_id());
