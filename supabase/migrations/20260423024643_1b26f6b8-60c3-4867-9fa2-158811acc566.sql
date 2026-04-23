
-- ============ INDEXES (the biggest win) ============
CREATE INDEX IF NOT EXISTS idx_itinerary_blocks_trip ON public.itinerary_blocks (trip_id);
CREATE INDEX IF NOT EXISTS idx_block_events_block ON public.block_events (block_id);
CREATE INDEX IF NOT EXISTS idx_staff_assignments_block ON public.staff_assignments (block_id);
CREATE INDEX IF NOT EXISTS idx_staff_assignments_user ON public.staff_assignments (user_id);
CREATE INDEX IF NOT EXISTS idx_block_event_vendors_event ON public.block_event_vendors (block_event_id);
CREATE INDEX IF NOT EXISTS idx_block_event_vendors_vendor ON public.block_event_vendors (vendor_id);
CREATE INDEX IF NOT EXISTS idx_block_event_tags_event ON public.block_event_tags (block_event_id);
CREATE INDEX IF NOT EXISTS idx_trip_vendors_trip ON public.trip_vendors (trip_id);
CREATE INDEX IF NOT EXISTS idx_trip_vendors_vendor ON public.trip_vendors (vendor_id);

-- ============ FAST ADMIN RLS HELPERS ============
-- Returns true if the current admin's org matches a trip's org
CREATE OR REPLACE FUNCTION public.admin_owns_trip(_trip_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trips t
    WHERE t.id = _trip_id AND t.org_id = public.get_user_org_id()
  );
$$;

CREATE OR REPLACE FUNCTION public.admin_owns_block(_block_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.admin_owns_trip((SELECT trip_id FROM public.itinerary_blocks WHERE id = _block_id));
$$;

CREATE OR REPLACE FUNCTION public.admin_owns_block_event(_block_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.admin_owns_block((SELECT block_id FROM public.block_events WHERE id = _block_event_id));
$$;

-- ============ REPLACE SLOW ADMIN POLICIES ============
DROP POLICY IF EXISTS "Admins manage org itinerary blocks" ON public.itinerary_blocks;
CREATE POLICY "Admins manage org itinerary blocks"
ON public.itinerary_blocks
FOR ALL
USING ((is_admin() AND public.admin_owns_trip(trip_id)) OR is_super_admin())
WITH CHECK ((is_admin() AND public.admin_owns_trip(trip_id)) OR is_super_admin());

DROP POLICY IF EXISTS "Admins manage org block events" ON public.block_events;
CREATE POLICY "Admins manage org block events"
ON public.block_events
FOR ALL
USING ((is_admin() AND public.admin_owns_block(block_id)) OR is_super_admin())
WITH CHECK ((is_admin() AND public.admin_owns_block(block_id)) OR is_super_admin());

DROP POLICY IF EXISTS "Admins manage staff assignments" ON public.staff_assignments;
CREATE POLICY "Admins manage staff assignments"
ON public.staff_assignments
FOR ALL
USING ((is_admin() AND public.admin_owns_block(block_id)) OR is_super_admin())
WITH CHECK ((is_admin() AND public.admin_owns_block(block_id)) OR is_super_admin());

DROP POLICY IF EXISTS "Admins can manage block_event_vendors" ON public.block_event_vendors;
CREATE POLICY "Admins can manage block_event_vendors"
ON public.block_event_vendors
FOR ALL
USING ((is_admin() AND public.admin_owns_block_event(block_event_id)) OR is_super_admin())
WITH CHECK ((is_admin() AND public.admin_owns_block_event(block_event_id)) OR is_super_admin());

DROP POLICY IF EXISTS "Admins manage org trip vendors" ON public.trip_vendors;
CREATE POLICY "Admins manage org trip vendors"
ON public.trip_vendors
FOR ALL
USING ((is_admin() AND public.admin_owns_trip(trip_id)) OR is_super_admin())
WITH CHECK ((is_admin() AND public.admin_owns_trip(trip_id)) OR is_super_admin());
