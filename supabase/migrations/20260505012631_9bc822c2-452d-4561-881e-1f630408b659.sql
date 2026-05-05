CREATE TABLE public.budget_report_designs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  canvas jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  is_industry boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_budget_report_designs_org ON public.budget_report_designs(org_id);

ALTER TABLE public.budget_report_designs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view their budget designs and industry presets"
  ON public.budget_report_designs FOR SELECT
  USING (is_industry = true OR org_id = public.get_user_org_id() OR public.is_super_admin());

CREATE POLICY "Org admins can insert budget designs in their org"
  ON public.budget_report_designs FOR INSERT
  WITH CHECK ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "Org admins can update their budget designs"
  ON public.budget_report_designs FOR UPDATE
  USING ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "Org admins can delete their budget designs"
  ON public.budget_report_designs FOR DELETE
  USING ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin());

CREATE TRIGGER update_budget_report_designs_updated_at
  BEFORE UPDATE ON public.budget_report_designs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();