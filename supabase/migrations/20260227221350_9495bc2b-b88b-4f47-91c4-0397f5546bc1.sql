
-- 1. Add vendor_type to vendors
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS vendor_type TEXT NOT NULL DEFAULT 'service';

-- 2. Create itinerary_blocks table
CREATE TABLE public.itinerary_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  title text NOT NULL,
  start_time time WITHOUT TIME ZONE,
  end_time time WITHOUT TIME ZONE,
  item_date date,
  location_vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  location_name text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.itinerary_blocks ENABLE ROW LEVEL SECURITY;

-- 3. Create block_events table
CREATE TABLE public.block_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  block_id uuid NOT NULL REFERENCES public.itinerary_blocks(id) ON DELETE CASCADE,
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  start_time time WITHOUT TIME ZONE,
  sort_order integer NOT NULL DEFAULT 0,
  cost numeric,
  notes text,
  confirmation_number text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.block_events ENABLE ROW LEVEL SECURITY;

-- 4. Helper function: check if vendor has block access (for vendor portal)
CREATE OR REPLACE FUNCTION public.vendor_has_block_trip_access(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.block_events be
    JOIN public.itinerary_blocks ib ON ib.id = be.block_id
    WHERE ib.trip_id = p_trip_id
    AND be.vendor_id IN (SELECT public.get_vendor_ids_for_user())
  )
$$;

-- 5. RLS policies for itinerary_blocks
CREATE POLICY "Admins manage org itinerary blocks"
ON public.itinerary_blocks FOR ALL
USING (
  (is_admin() AND EXISTS (
    SELECT 1 FROM trips WHERE trips.id = itinerary_blocks.trip_id AND trips.org_id = get_user_org_id()
  )) OR is_super_admin()
);

CREATE POLICY "Clients view own itinerary blocks"
ON public.itinerary_blocks FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM trips WHERE trips.id = itinerary_blocks.trip_id AND trips.client_id = get_client_id_for_user()
  )
);

CREATE POLICY "Vendors view assigned itinerary blocks"
ON public.itinerary_blocks FOR SELECT
USING (
  is_vendor() AND (vendor_has_trip_access(trip_id) OR vendor_has_block_trip_access(trip_id))
);

-- 6. RLS policies for block_events
CREATE POLICY "Admins manage org block events"
ON public.block_events FOR ALL
USING (
  (is_admin() AND EXISTS (
    SELECT 1 FROM itinerary_blocks ib
    JOIN trips t ON t.id = ib.trip_id
    WHERE ib.id = block_events.block_id AND t.org_id = get_user_org_id()
  )) OR is_super_admin()
);

CREATE POLICY "Clients view own block events"
ON public.block_events FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM itinerary_blocks ib
    JOIN trips t ON t.id = ib.trip_id
    WHERE ib.id = block_events.block_id AND t.client_id = get_client_id_for_user()
  )
);

CREATE POLICY "Vendors view assigned block events"
ON public.block_events FOR SELECT
USING (
  is_vendor() AND EXISTS (
    SELECT 1 FROM itinerary_blocks ib
    WHERE ib.id = block_events.block_id
    AND (vendor_has_trip_access(ib.trip_id) OR vendor_has_block_trip_access(ib.trip_id))
  )
);

-- 7. Updated_at triggers
CREATE TRIGGER update_itinerary_blocks_updated_at
BEFORE UPDATE ON public.itinerary_blocks
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_block_events_updated_at
BEFORE UPDATE ON public.block_events
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
