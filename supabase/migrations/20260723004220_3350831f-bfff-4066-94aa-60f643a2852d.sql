-- staff_members
CREATE TABLE public.staff_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  name text NOT NULL,
  email text,
  phone text,
  position text,
  hourly_rate numeric,
  color text NOT NULL DEFAULT '#6366f1',
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  linked_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_members TO authenticated;
GRANT ALL ON public.staff_members TO service_role;

ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage staff_members in their org"
  ON public.staff_members FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id() OR public.is_super_admin())
  WITH CHECK (org_id = public.get_user_org_id() OR public.is_super_admin());

CREATE POLICY "Staff read staff_members in their org"
  ON public.staff_members FOR SELECT TO authenticated
  USING (
    public.is_staff() AND org_id = public.get_staff_org_id()
  );

CREATE INDEX staff_members_org_idx ON public.staff_members(org_id);
CREATE INDEX staff_members_linked_user_idx ON public.staff_members(linked_user_id);

CREATE TRIGGER staff_members_updated_at
  BEFORE UPDATE ON public.staff_members
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- staff_shifts
CREATE TABLE public.staff_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  staff_member_id uuid NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  shift_date date NOT NULL,
  start_time time,
  end_time time,
  title text,
  notes text,
  color text,
  trip_id uuid,
  block_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_shifts TO authenticated;
GRANT ALL ON public.staff_shifts TO service_role;

ALTER TABLE public.staff_shifts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage staff_shifts in their org"
  ON public.staff_shifts FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id() OR public.is_super_admin())
  WITH CHECK (org_id = public.get_user_org_id() OR public.is_super_admin());

CREATE POLICY "Staff read own staff_shifts"
  ON public.staff_shifts FOR SELECT TO authenticated
  USING (
    public.is_staff() AND org_id = public.get_staff_org_id()
  );

CREATE INDEX staff_shifts_org_date_idx ON public.staff_shifts(org_id, shift_date);
CREATE INDEX staff_shifts_member_idx ON public.staff_shifts(staff_member_id);

CREATE TRIGGER staff_shifts_updated_at
  BEFORE UPDATE ON public.staff_shifts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Backfill: create staff_members from existing user-based staff
INSERT INTO public.staff_members (org_id, name, email, phone, position, hourly_rate, notes, linked_user_id)
SELECT
  ur.org_id,
  COALESCE(NULLIF(TRIM(p.full_name), ''), NULLIF(TRIM(CONCAT_WS(' ', p.first_name, p.last_name)), ''), p.email, 'Unnamed'),
  p.email,
  sp.phone,
  sp.position,
  sp.hourly_rate,
  sp.availability_notes,
  ur.user_id
FROM public.user_roles ur
JOIN public.profiles p ON p.id = ur.user_id
LEFT JOIN public.staff_profiles sp ON sp.user_id = ur.user_id AND sp.org_id = ur.org_id
WHERE ur.role = 'staff' AND ur.org_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- Backfill: convert existing staff_assignments -> staff_shifts
INSERT INTO public.staff_shifts (org_id, staff_member_id, shift_date, start_time, end_time, title, trip_id, block_id)
SELECT
  t.org_id,
  sm.id,
  COALESCE(ib.item_date, CURRENT_DATE),
  ib.start_time,
  ib.end_time,
  ib.title,
  ib.trip_id,
  ib.id
FROM public.staff_assignments sa
JOIN public.itinerary_blocks ib ON ib.id = sa.block_id
JOIN public.trips t ON t.id = ib.trip_id
JOIN public.staff_members sm ON sm.linked_user_id = sa.user_id AND sm.org_id = t.org_id
WHERE ib.item_date IS NOT NULL;