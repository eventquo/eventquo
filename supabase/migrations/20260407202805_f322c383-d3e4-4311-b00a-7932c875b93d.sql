
-- Table to store Square & Helcim API keys per org (mirrors org_stripe_keys pattern)
CREATE TABLE public.org_payment_keys (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('square', 'helcim')),
  api_key TEXT NOT NULL,
  environment TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  is_valid BOOLEAN NOT NULL DEFAULT true,
  location_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(org_id, provider)
);

-- Add payment_provider column to organizations
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS payment_provider TEXT NOT NULL DEFAULT 'stripe' CHECK (payment_provider IN ('stripe', 'square', 'helcim'));

-- RLS
ALTER TABLE public.org_payment_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage their org payment keys"
  ON public.org_payment_keys
  FOR ALL
  TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());
