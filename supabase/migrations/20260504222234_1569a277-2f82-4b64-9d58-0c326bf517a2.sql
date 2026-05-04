CREATE TABLE IF NOT EXISTS public.itinerary_designs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid,
  name text NOT NULL,
  canvas jsonb NOT NULL DEFAULT '{"pages":[{"id":"p1","blocks":[]}],"settings":{"pageSize":"letter","timeFormat":"12h"}}'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  is_industry boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_itinerary_designs_org ON public.itinerary_designs(org_id);

ALTER TABLE public.itinerary_designs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View org designs and industry presets"
  ON public.itinerary_designs FOR SELECT
  USING (is_industry = true OR org_id = public.get_user_org_id());

CREATE POLICY "Org admins manage org designs"
  ON public.itinerary_designs FOR ALL
  USING (org_id = public.get_user_org_id() AND public.is_admin())
  WITH CHECK (org_id = public.get_user_org_id() AND public.is_admin());

CREATE POLICY "Super admins manage industry designs"
  ON public.itinerary_designs FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE TRIGGER trg_itinerary_designs_updated
  BEFORE UPDATE ON public.itinerary_designs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();