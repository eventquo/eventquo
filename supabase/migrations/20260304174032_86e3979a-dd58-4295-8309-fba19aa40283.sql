
-- Add invite_role column to admin_invites
ALTER TABLE public.admin_invites ADD COLUMN IF NOT EXISTS invite_role text NOT NULL DEFAULT 'admin';

-- Create staff_assignments table
CREATE TABLE IF NOT EXISTS public.staff_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  block_id uuid NOT NULL REFERENCES public.itinerary_blocks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(block_id, user_id)
);

ALTER TABLE public.staff_assignments ENABLE ROW LEVEL SECURITY;

-- Helper: check if current user is staff
CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(auth.uid(), 'staff')
$$;

-- Helper: get staff user's org_id
CREATE OR REPLACE FUNCTION public.get_staff_org_id()
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT org_id FROM public.user_roles
  WHERE user_id = auth.uid() AND role = 'staff'
  LIMIT 1
$$;

-- Helper: check if staff user has access to a trip via block assignments
CREATE OR REPLACE FUNCTION public.staff_has_trip_access(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.staff_assignments sa
    JOIN public.itinerary_blocks ib ON ib.id = sa.block_id
    WHERE ib.trip_id = p_trip_id
    AND sa.user_id = auth.uid()
  )
$$;

-- RLS: Admins manage staff assignments in their org
CREATE POLICY "Admins manage staff assignments"
ON public.staff_assignments
FOR ALL
TO authenticated
USING (
  (is_admin() AND EXISTS (
    SELECT 1 FROM itinerary_blocks ib
    JOIN trips t ON t.id = ib.trip_id
    WHERE ib.id = staff_assignments.block_id
    AND t.org_id = get_user_org_id()
  ))
  OR is_super_admin()
);

-- RLS: Staff view their own assignments
CREATE POLICY "Staff view own assignments"
ON public.staff_assignments
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- RLS: Staff can view trips they are assigned to
CREATE POLICY "Staff view assigned trips"
ON public.trips
FOR SELECT
TO authenticated
USING (is_staff() AND staff_has_trip_access(id));

-- RLS: Staff can view itinerary blocks on assigned trips
CREATE POLICY "Staff view assigned itinerary blocks"
ON public.itinerary_blocks
FOR SELECT
TO authenticated
USING (is_staff() AND staff_has_trip_access(trip_id));

-- RLS: Staff can view block events on assigned trips
CREATE POLICY "Staff view assigned block events"
ON public.block_events
FOR SELECT
TO authenticated
USING (is_staff() AND EXISTS (
  SELECT 1 FROM itinerary_blocks ib
  WHERE ib.id = block_events.block_id
  AND staff_has_trip_access(ib.trip_id)
));

-- RLS: Staff can view vendors on assigned trips
CREATE POLICY "Staff view vendors on assigned trips"
ON public.vendors
FOR SELECT
TO authenticated
USING (is_staff() AND EXISTS (
  SELECT 1 FROM trip_vendors tv
  JOIN trips t ON t.id = tv.trip_id
  WHERE tv.vendor_id = vendors.id
  AND staff_has_trip_access(t.id)
));

-- RLS: Staff can view their own org
CREATE POLICY "Staff view own org"
ON public.organizations
FOR SELECT
TO authenticated
USING (is_staff() AND id = get_staff_org_id());

-- RLS: Staff can view planner profiles
CREATE POLICY "Staff view planner profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (is_staff() AND EXISTS (
  SELECT 1 FROM organizations o
  JOIN trips t ON t.org_id = o.id
  WHERE o.owner_id = profiles.id
  AND staff_has_trip_access(t.id)
));

-- Also allow staff to view/update own profile
CREATE POLICY "Staff manage own profile"
ON public.profiles
FOR ALL
TO authenticated
USING (is_staff() AND auth.uid() = id)
WITH CHECK (is_staff() AND auth.uid() = id);

-- Staff can view trip_vendors on assigned trips
CREATE POLICY "Staff view trip vendors on assigned trips"
ON public.trip_vendors
FOR SELECT
TO authenticated
USING (is_staff() AND staff_has_trip_access(trip_id));
