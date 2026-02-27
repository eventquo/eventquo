
-- Fix infinite recursion: create a security definer function to check vendor trip access
CREATE OR REPLACE FUNCTION public.vendor_has_trip_access(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.itinerary_items
    WHERE trip_id = p_trip_id
    AND vendor_id IN (SELECT public.get_vendor_ids_for_user())
  )
$$;

-- Drop and recreate the recursive policy on itinerary_items
DROP POLICY IF EXISTS "Vendors view assigned itinerary items" ON public.itinerary_items;
CREATE POLICY "Vendors view assigned itinerary items"
ON public.itinerary_items FOR SELECT TO authenticated
USING (
  public.is_vendor() AND public.vendor_has_trip_access(trip_id)
);

-- Also fix trips policy that references itinerary_items (could cascade)
DROP POLICY IF EXISTS "Vendors view assigned trips" ON public.trips;
CREATE POLICY "Vendors view assigned trips"
ON public.trips FOR SELECT TO authenticated
USING (
  public.is_vendor() AND public.vendor_has_trip_access(id)
);

-- Fix clients policy
DROP POLICY IF EXISTS "Vendors view trip clients" ON public.clients;
CREATE POLICY "Vendors view trip clients"
ON public.clients FOR SELECT TO authenticated
USING (
  is_vendor() AND EXISTS (
    SELECT 1 FROM trips t
    WHERE t.client_id = clients.id
    AND public.vendor_has_trip_access(t.id)
  )
);

-- Fix organizations policy
DROP POLICY IF EXISTS "Vendors view assigned orgs" ON public.organizations;
CREATE POLICY "Vendors view assigned orgs"
ON public.organizations FOR SELECT TO authenticated
USING (
  is_vendor() AND EXISTS (
    SELECT 1 FROM trips t
    WHERE t.org_id = organizations.id
    AND public.vendor_has_trip_access(t.id)
  )
);

-- Fix profiles policy
DROP POLICY IF EXISTS "Vendors view planner profiles" ON public.profiles;
CREATE POLICY "Vendors view planner profiles"
ON public.profiles FOR SELECT TO authenticated
USING (
  is_vendor() AND EXISTS (
    SELECT 1 FROM organizations o
    JOIN trips t ON t.org_id = o.id
    WHERE o.owner_id = profiles.id
    AND public.vendor_has_trip_access(t.id)
  )
);
