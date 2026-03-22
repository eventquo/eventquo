
CREATE TABLE public.org_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  module_key text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, module_key)
);

ALTER TABLE public.org_modules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view own org modules"
  ON public.org_modules FOR SELECT TO authenticated
  USING (org_id = public.get_user_org_id());

CREATE POLICY "Admins can insert own org modules"
  ON public.org_modules FOR INSERT TO authenticated
  WITH CHECK (org_id = public.get_user_org_id() AND public.is_admin());

CREATE POLICY "Admins can update own org modules"
  ON public.org_modules FOR UPDATE TO authenticated
  USING (org_id = public.get_user_org_id() AND public.is_admin())
  WITH CHECK (org_id = public.get_user_org_id() AND public.is_admin());

CREATE TRIGGER update_org_modules_updated_at
  BEFORE UPDATE ON public.org_modules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
