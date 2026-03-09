
-- Table to track org add-on subscriptions
CREATE TABLE public.org_addons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  addon_key text NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  stripe_subscription_id text,
  activated_at timestamp with time zone,
  cancelled_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (org_id, addon_key)
);

ALTER TABLE public.org_addons ENABLE ROW LEVEL SECURITY;

-- Admins can view their own org add-ons
CREATE POLICY "Admins view own org addons" ON public.org_addons
  FOR SELECT TO authenticated
  USING (is_admin() AND org_id = get_user_org_id() OR is_super_admin());

-- Only service role can insert/update (via edge functions)
CREATE POLICY "Service role manages addons" ON public.org_addons
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);

-- Super admins can manage all
CREATE POLICY "Super admins manage all addons" ON public.org_addons
  FOR ALL TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());
