
-- Add user_id to vendors for auth linking
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS user_id uuid;

-- Helper function: get vendor IDs for current user
CREATE OR REPLACE FUNCTION public.get_vendor_ids_for_user()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.vendors WHERE user_id = auth.uid()
$$;

-- Helper function: check if user is a vendor
CREATE OR REPLACE FUNCTION public.is_vendor()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(auth.uid(), 'vendor')
$$;

-- Vendors can view their own vendor records
CREATE POLICY "Vendors view own record"
ON public.vendors
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- Vendors can view trips they're assigned to (via itinerary_items)
CREATE POLICY "Vendors view assigned trips"
ON public.trips
FOR SELECT
TO authenticated
USING (
  public.is_vendor() AND EXISTS (
    SELECT 1 FROM itinerary_items ii
    WHERE ii.trip_id = trips.id
    AND ii.vendor_id IN (SELECT public.get_vendor_ids_for_user())
  )
);

-- Vendors can view ALL itinerary items for trips they're part of (full itinerary)
CREATE POLICY "Vendors view assigned itinerary items"
ON public.itinerary_items
FOR SELECT
TO authenticated
USING (
  public.is_vendor() AND EXISTS (
    SELECT 1 FROM itinerary_items ii2
    WHERE ii2.trip_id = itinerary_items.trip_id
    AND ii2.vendor_id IN (SELECT public.get_vendor_ids_for_user())
  )
);

-- Vendors can view organizations for their assigned trips (planner info)
CREATE POLICY "Vendors view assigned orgs"
ON public.organizations
FOR SELECT
TO authenticated
USING (
  public.is_vendor() AND EXISTS (
    SELECT 1 FROM trips t
    JOIN itinerary_items ii ON ii.trip_id = t.id
    WHERE t.org_id = organizations.id
    AND ii.vendor_id IN (SELECT public.get_vendor_ids_for_user())
  )
);

-- Vendors can view planner profiles (contact info)
CREATE POLICY "Vendors view planner profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  public.is_vendor() AND EXISTS (
    SELECT 1 FROM organizations o
    JOIN trips t ON t.org_id = o.id
    JOIN itinerary_items ii ON ii.trip_id = t.id
    WHERE o.owner_id = profiles.id
    AND ii.vendor_id IN (SELECT public.get_vendor_ids_for_user())
  )
);

-- Vendors can view clients on their assigned trips
CREATE POLICY "Vendors view trip clients"
ON public.clients
FOR SELECT
TO authenticated
USING (
  public.is_vendor() AND EXISTS (
    SELECT 1 FROM trips t
    JOIN itinerary_items ii ON ii.trip_id = t.id
    WHERE t.client_id = clients.id
    AND ii.vendor_id IN (SELECT public.get_vendor_ids_for_user())
  )
);
