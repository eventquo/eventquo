
-- Track which vendors are assigned to a trip, with their cost and confirmation
CREATE TABLE public.trip_vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  cost numeric DEFAULT NULL,
  confirmation_number text DEFAULT NULL,
  notes text DEFAULT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(trip_id, vendor_id)
);

ALTER TABLE public.trip_vendors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org trip vendors"
ON public.trip_vendors FOR ALL
USING (
  (is_admin() AND EXISTS (
    SELECT 1 FROM trips t WHERE t.id = trip_vendors.trip_id AND t.org_id = get_user_org_id()
  )) OR is_super_admin()
);

CREATE POLICY "Clients view own trip vendors"
ON public.trip_vendors FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM trips t WHERE t.id = trip_vendors.trip_id AND t.client_id = get_client_id_for_user()
  )
);

CREATE POLICY "Vendors view own trip vendor records"
ON public.trip_vendors FOR SELECT
USING (
  is_vendor() AND EXISTS (
    SELECT 1 FROM trips t WHERE t.id = trip_vendors.trip_id AND (vendor_has_trip_access(t.id) OR vendor_has_block_trip_access(t.id))
  )
);

CREATE TRIGGER update_trip_vendors_updated_at
BEFORE UPDATE ON public.trip_vendors
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
