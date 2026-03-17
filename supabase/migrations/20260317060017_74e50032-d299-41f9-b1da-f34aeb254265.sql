
-- Staff profiles: extended info for staff members
CREATE TABLE public.staff_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  position text,
  hourly_rate numeric(10,2),
  phone text,
  availability_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, org_id)
);

ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage staff profiles in their org"
  ON public.staff_profiles FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Staff can view own profile"
  ON public.staff_profiles FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE TRIGGER update_staff_profiles_updated_at
  BEFORE UPDATE ON public.staff_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Staff timesheets: actual time tracking
CREATE TABLE public.staff_timesheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  block_id uuid,
  trip_id uuid REFERENCES public.trips(id) ON DELETE CASCADE,
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  clock_in timestamptz,
  clock_out timestamptz,
  actual_hours numeric(6,2),
  status text NOT NULL DEFAULT 'pending',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.staff_timesheets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage timesheets in their org"
  ON public.staff_timesheets FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Staff can view and update own timesheets"
  ON public.staff_timesheets FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE TRIGGER update_staff_timesheets_updated_at
  BEFORE UPDATE ON public.staff_timesheets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Open shifts: shifts that staff can claim
CREATE TABLE public.open_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  trip_id uuid REFERENCES public.trips(id) ON DELETE CASCADE,
  block_id uuid,
  title text NOT NULL,
  description text,
  shift_date date,
  start_time time,
  end_time time,
  hourly_rate numeric(10,2),
  slots_available int NOT NULL DEFAULT 1,
  slots_filled int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open',
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.open_shifts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage open shifts in their org"
  ON public.open_shifts FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Staff can view open shifts in their org"
  ON public.open_shifts FOR SELECT TO authenticated
  USING (org_id = public.get_staff_org_id());

CREATE TRIGGER update_open_shifts_updated_at
  BEFORE UPDATE ON public.open_shifts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Shift claims: junction for staff claiming open shifts
CREATE TABLE public.shift_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id uuid NOT NULL REFERENCES public.open_shifts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  claimed_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  UNIQUE (shift_id, user_id)
);

ALTER TABLE public.shift_claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage shift claims"
  ON public.shift_claims FOR ALL TO authenticated
  USING (
    shift_id IN (SELECT id FROM public.open_shifts WHERE org_id = public.get_user_org_id())
  )
  WITH CHECK (
    shift_id IN (SELECT id FROM public.open_shifts WHERE org_id = public.get_user_org_id())
  );

CREATE POLICY "Staff can manage own claims"
  ON public.shift_claims FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
