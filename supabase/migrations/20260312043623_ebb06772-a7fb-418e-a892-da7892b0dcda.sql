
-- Vendor ratings (clients rate vendors after events)
CREATE TABLE public.vendor_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_vendor_id uuid NOT NULL,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  rating smallint NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (trip_vendor_id, user_id)
);

ALTER TABLE public.vendor_ratings ENABLE ROW LEVEL SECURITY;

-- Clients can insert/update their own ratings
CREATE POLICY "Clients manage own ratings" ON public.vendor_ratings
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Admins can view ratings for their org's vendors
CREATE POLICY "Admins view org vendor ratings" ON public.vendor_ratings
  FOR SELECT TO authenticated
  USING (
    is_admin() AND EXISTS (
      SELECT 1 FROM public.vendors v WHERE v.id = vendor_ratings.vendor_id AND v.org_id = get_user_org_id()
    )
  );

-- Super admins full access
CREATE POLICY "Super admins manage all ratings" ON public.vendor_ratings
  FOR ALL TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

-- Venue rooms for location-type vendors
CREATE TABLE public.vendor_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  name text NOT NULL,
  width_ft numeric NOT NULL DEFAULT 40,
  height_ft numeric NOT NULL DEFAULT 30,
  canvas_data jsonb DEFAULT '{}'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vendor_rooms ENABLE ROW LEVEL SECURITY;

-- Admins manage rooms for their org vendors
CREATE POLICY "Admins manage org vendor rooms" ON public.vendor_rooms
  FOR ALL TO authenticated
  USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM public.vendors v WHERE v.id = vendor_rooms.vendor_id AND v.org_id = get_user_org_id()
    )) OR is_super_admin()
  )
  WITH CHECK (
    (is_admin() AND EXISTS (
      SELECT 1 FROM public.vendors v WHERE v.id = vendor_rooms.vendor_id AND v.org_id = get_user_org_id()
    )) OR is_super_admin()
  );
