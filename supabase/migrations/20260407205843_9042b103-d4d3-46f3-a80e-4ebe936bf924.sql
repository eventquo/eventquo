
-- Table to store per-org Meta social platform credentials
CREATE TABLE public.social_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('facebook', 'instagram', 'whatsapp')),
  page_id TEXT,
  page_name TEXT,
  page_access_token TEXT,
  whatsapp_phone_number_id TEXT,
  whatsapp_business_account_id TEXT,
  meta_app_id TEXT,
  meta_app_secret TEXT,
  is_connected BOOLEAN NOT NULL DEFAULT false,
  connected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, platform)
);

ALTER TABLE public.social_integrations ENABLE ROW LEVEL SECURITY;

-- Only org admins can manage their social integrations
CREATE POLICY "Org admins can manage social integrations"
  ON public.social_integrations
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.org_id = social_integrations.org_id
      AND user_roles.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.org_id = social_integrations.org_id
      AND user_roles.role = 'admin'
    )
  );
