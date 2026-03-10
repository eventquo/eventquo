
-- Seating plans table
CREATE TABLE public.seating_plans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Untitled Plan',
  canvas_data JSONB NOT NULL DEFAULT '{"tables":[],"objects":[]}'::jsonb,
  width INTEGER NOT NULL DEFAULT 800,
  height INTEGER NOT NULL DEFAULT 600,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.seating_plans ENABLE ROW LEVEL SECURITY;

-- RLS: admins manage their org's seating plans
CREATE POLICY "Admins manage org seating plans"
  ON public.seating_plans
  FOR ALL
  TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Auto-set org_id trigger
CREATE TRIGGER set_seating_plans_org_id
  BEFORE INSERT ON public.seating_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.set_org_id();

-- Auto-update updated_at
CREATE TRIGGER update_seating_plans_updated_at
  BEFORE UPDATE ON public.seating_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
