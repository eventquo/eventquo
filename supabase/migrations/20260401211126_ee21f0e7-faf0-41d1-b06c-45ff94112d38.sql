
-- Table for super admin feature overrides per organization
CREATE TABLE public.org_feature_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  override_key text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  value_text text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, override_key)
);

ALTER TABLE public.org_feature_overrides ENABLE ROW LEVEL SECURITY;

-- Super admins can manage all overrides
CREATE POLICY "Super admins manage overrides"
ON public.org_feature_overrides
FOR ALL TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

-- Admins can read their own org overrides
CREATE POLICY "Admins read own org overrides"
ON public.org_feature_overrides
FOR SELECT TO authenticated
USING (org_id = public.get_user_org_id());

-- Updated_at trigger
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.org_feature_overrides
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
