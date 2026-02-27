
-- Fix: Drop restrictive vendor policies and recreate as permissive

-- clients
DROP POLICY IF EXISTS "Vendors view trip clients" ON public.clients;
CREATE POLICY "Vendors view trip clients"
ON public.clients FOR SELECT TO authenticated
USING (
  is_vendor() AND EXISTS (
    SELECT 1 FROM trips t
    JOIN itinerary_items ii ON ii.trip_id = t.id
    WHERE t.client_id = clients.id
    AND ii.vendor_id IN (SELECT get_vendor_ids_for_user())
  )
);

-- itinerary_items
DROP POLICY IF EXISTS "Vendors view assigned itinerary items" ON public.itinerary_items;
CREATE POLICY "Vendors view assigned itinerary items"
ON public.itinerary_items FOR SELECT TO authenticated
USING (
  is_vendor() AND EXISTS (
    SELECT 1 FROM itinerary_items ii2
    WHERE ii2.trip_id = itinerary_items.trip_id
    AND ii2.vendor_id IN (SELECT get_vendor_ids_for_user())
  )
);

-- trips
DROP POLICY IF EXISTS "Vendors view assigned trips" ON public.trips;
CREATE POLICY "Vendors view assigned trips"
ON public.trips FOR SELECT TO authenticated
USING (
  is_vendor() AND EXISTS (
    SELECT 1 FROM itinerary_items ii
    WHERE ii.trip_id = trips.id
    AND ii.vendor_id IN (SELECT get_vendor_ids_for_user())
  )
);

-- organizations
DROP POLICY IF EXISTS "Vendors view assigned orgs" ON public.organizations;
CREATE POLICY "Vendors view assigned orgs"
ON public.organizations FOR SELECT TO authenticated
USING (
  is_vendor() AND EXISTS (
    SELECT 1 FROM trips t
    JOIN itinerary_items ii ON ii.trip_id = t.id
    WHERE t.org_id = organizations.id
    AND ii.vendor_id IN (SELECT get_vendor_ids_for_user())
  )
);

-- profiles
DROP POLICY IF EXISTS "Vendors view planner profiles" ON public.profiles;
CREATE POLICY "Vendors view planner profiles"
ON public.profiles FOR SELECT TO authenticated
USING (
  is_vendor() AND EXISTS (
    SELECT 1 FROM organizations o
    JOIN trips t ON t.org_id = o.id
    JOIN itinerary_items ii ON ii.trip_id = t.id
    WHERE o.owner_id = profiles.id
    AND ii.vendor_id IN (SELECT get_vendor_ids_for_user())
  )
);
