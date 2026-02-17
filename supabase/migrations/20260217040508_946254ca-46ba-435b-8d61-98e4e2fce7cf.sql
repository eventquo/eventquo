
-- Trip updates: general updates visible to clients
CREATE TABLE public.trip_updates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  content TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.trip_updates ENABLE ROW LEVEL SECURITY;

-- Admins can CRUD
CREATE POLICY "Admins manage trip updates"
  ON public.trip_updates FOR ALL
  USING (public.is_admin());

-- Clients can view updates for their own trips
CREATE POLICY "Clients view own trip updates"
  ON public.trip_updates FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.trips
    WHERE trips.id = trip_updates.trip_id
      AND trips.client_id = public.get_client_id_for_user()
  ));

CREATE INDEX idx_trip_updates_trip_id ON public.trip_updates(trip_id);
