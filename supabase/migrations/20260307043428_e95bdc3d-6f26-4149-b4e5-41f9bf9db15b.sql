
-- Event types table (flexible, org-specific)
CREATE TABLE public.event_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#6b7280',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.event_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org event types"
  ON public.event_types FOR ALL
  TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Blocked dates table (org-specific, with optional label and date range)
CREATE TABLE public.blocked_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date NOT NULL,
  label text,
  created_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.blocked_dates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org blocked dates"
  ON public.blocked_dates FOR ALL
  TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Add event_type_id to trips table
ALTER TABLE public.trips ADD COLUMN event_type_id uuid REFERENCES public.event_types(id) ON DELETE SET NULL;

-- Add set_org_id trigger for event_types
CREATE TRIGGER set_event_types_org_id BEFORE INSERT ON public.event_types
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

-- Add set_org_id trigger for blocked_dates
CREATE TRIGGER set_blocked_dates_org_id BEFORE INSERT ON public.blocked_dates
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();
