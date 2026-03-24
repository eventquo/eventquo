
-- Table to store per-org webhook API keys
CREATE TABLE public.webhook_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  api_key TEXT NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  label TEXT DEFAULT 'Default',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(org_id, api_key)
);

ALTER TABLE public.webhook_keys ENABLE ROW LEVEL SECURITY;

-- Admins can manage their own org's webhook keys
CREATE POLICY "Admins can manage own org webhook keys"
  ON public.webhook_keys
  FOR ALL
  TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Updated_at trigger
CREATE TRIGGER update_webhook_keys_updated_at
  BEFORE UPDATE ON public.webhook_keys
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
