CREATE TABLE public.appsumo_licenses (
  license_key text PRIMARY KEY,
  prev_license_key text,
  parent_license_key text,
  partner_plan_name text,
  unit_quantity integer,
  tier integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'inactive',
  org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  redeemed_by uuid,
  redeemed_at timestamptz,
  last_event text,
  extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  appsumo_created_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX appsumo_licenses_org_idx ON public.appsumo_licenses(org_id);
CREATE INDEX appsumo_licenses_prev_idx ON public.appsumo_licenses(prev_license_key);

GRANT SELECT ON public.appsumo_licenses TO authenticated;
GRANT ALL ON public.appsumo_licenses TO service_role;
ALTER TABLE public.appsumo_licenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins view appsumo licenses" ON public.appsumo_licenses
  FOR SELECT TO authenticated USING (public.is_super_admin());
CREATE POLICY "Org admins view own appsumo licenses" ON public.appsumo_licenses
  FOR SELECT TO authenticated USING (org_id IS NOT NULL AND public.user_is_admin_of_org(auth.uid(), org_id));

CREATE TRIGGER appsumo_licenses_updated_at BEFORE UPDATE ON public.appsumo_licenses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();