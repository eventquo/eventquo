
-- Fix event_guests: Admin policy needs org scoping via event_id -> trips.org_id
DROP POLICY IF EXISTS "Admins can manage guests" ON public.event_guests;
CREATE POLICY "Admins can manage guests"
  ON public.event_guests
  FOR ALL
  TO authenticated
  USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM trips t WHERE t.id = event_guests.event_id AND t.org_id = get_user_org_id()
    )) OR is_super_admin()
  )
  WITH CHECK (
    (is_admin() AND EXISTS (
      SELECT 1 FROM trips t WHERE t.id = event_guests.event_id AND t.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- Fix event_guest_fields: Admin policy needs org scoping via event_id -> trips.org_id
DROP POLICY IF EXISTS "Admins can manage guest fields" ON public.event_guest_fields;
CREATE POLICY "Admins can manage guest fields"
  ON public.event_guest_fields
  FOR ALL
  TO authenticated
  USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM trips t WHERE t.id = event_guest_fields.event_id AND t.org_id = get_user_org_id()
    )) OR is_super_admin()
  )
  WITH CHECK (
    (is_admin() AND EXISTS (
      SELECT 1 FROM trips t WHERE t.id = event_guest_fields.event_id AND t.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- Fix block_event_vendors: Admin policy needs org scoping
DROP POLICY IF EXISTS "Admins can manage block_event_vendors" ON public.block_event_vendors;
CREATE POLICY "Admins can manage block_event_vendors"
  ON public.block_event_vendors
  FOR ALL
  TO authenticated
  USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM block_events be
      JOIN itinerary_blocks ib ON ib.id = be.block_id
      JOIN trips t ON t.id = ib.trip_id
      WHERE be.id = block_event_vendors.block_event_id AND t.org_id = get_user_org_id()
    )) OR is_super_admin()
  )
  WITH CHECK (
    (is_admin() AND EXISTS (
      SELECT 1 FROM block_events be
      JOIN itinerary_blocks ib ON ib.id = be.block_id
      JOIN trips t ON t.id = ib.trip_id
      WHERE be.id = block_event_vendors.block_event_id AND t.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- Fix staff read on block_event_vendors: scope to staff org
DROP POLICY IF EXISTS "Staff can read block_event_vendors" ON public.block_event_vendors;
CREATE POLICY "Staff can read block_event_vendors"
  ON public.block_event_vendors
  FOR SELECT
  TO authenticated
  USING (
    is_staff() AND EXISTS (
      SELECT 1 FROM block_events be
      JOIN itinerary_blocks ib ON ib.id = be.block_id
      JOIN trips t ON t.id = ib.trip_id
      WHERE be.id = block_event_vendors.block_event_id AND t.org_id = get_staff_org_id()
    )
  );
