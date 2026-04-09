
-- 1. Create a consolidated visibility helper that short-circuits for self-access
CREATE OR REPLACE FUNCTION public.can_view_profile(_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT
    -- Self-access: instant return
    auth.uid() = _profile_id
    -- Admin/super_admin: can see all
    OR EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role IN ('admin', 'super_admin')
    )
    -- Staff: can see profiles of org owners whose trips they're assigned to
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'staff'
      AND EXISTS (
        SELECT 1 FROM public.staff_assignments sa
        JOIN public.itinerary_blocks ib ON ib.id = sa.block_id
        JOIN public.trips t ON t.id = ib.trip_id
        JOIN public.organizations o ON o.id = t.org_id
        WHERE sa.user_id = auth.uid() AND o.owner_id = _profile_id
      )
    )
    -- Vendor: can see profiles of org owners whose trips they have items on
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'vendor'
      AND EXISTS (
        SELECT 1 FROM public.itinerary_items ii
        JOIN public.trips t ON t.id = ii.trip_id
        JOIN public.organizations o ON o.id = t.org_id
        WHERE ii.vendor_id IN (SELECT id FROM public.vendors WHERE user_id = auth.uid())
          AND o.owner_id = _profile_id
      )
    );
$$;

-- 2. Drop the old individual SELECT policies
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Staff view planner profiles" ON public.profiles;
DROP POLICY IF EXISTS "Vendors view planner profiles" ON public.profiles;

-- 3. Create one consolidated SELECT policy
CREATE POLICY "Users can view profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.can_view_profile(id));

-- 4. Replace the UPDATE policy to use a simple short-circuit pattern
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.can_manage_profile(id))
  WITH CHECK (auth.uid() = id OR public.can_manage_profile(id));
