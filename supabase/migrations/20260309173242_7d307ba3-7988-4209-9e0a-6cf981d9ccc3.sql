
-- Track overage high-water marks per billing period
CREATE TABLE public.overage_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('contact', 'event', 'user')),
  billing_month TEXT NOT NULL, -- format: '2026-03'
  high_water_mark INTEGER NOT NULL DEFAULT 0,
  plan_limit INTEGER NOT NULL DEFAULT 0,
  rate_cents INTEGER NOT NULL DEFAULT 10, -- $0.10 = 10 cents
  billed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, resource_type, billing_month)
);

ALTER TABLE public.overage_tracking ENABLE ROW LEVEL SECURITY;

-- Admins can read their own org's overage tracking
CREATE POLICY "Admins can view own org overage tracking"
  ON public.overage_tracking
  FOR SELECT
  TO authenticated
  USING (org_id IN (SELECT id FROM public.organizations WHERE owner_id = auth.uid()));

-- Only service role / edge functions can insert/update
CREATE POLICY "Service role manages overage tracking"
  ON public.overage_tracking
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
