
-- Table to store per-org Stripe API keys securely
CREATE TABLE public.org_stripe_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  stripe_secret_key text NOT NULL,
  is_valid boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.org_stripe_keys ENABLE ROW LEVEL SECURITY;

-- NO direct SELECT policy — only service_role (edge functions) can read the key
-- Admins can only INSERT/UPDATE their own org's key via edge function

-- Trigger for updated_at
CREATE TRIGGER update_org_stripe_keys_updated_at
  BEFORE UPDATE ON public.org_stripe_keys
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
