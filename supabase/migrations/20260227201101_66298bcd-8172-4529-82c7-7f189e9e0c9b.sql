
-- Junction table for many-to-many relationship between trips and clients
CREATE TABLE public.trip_clients (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(trip_id, client_id)
);

-- Enable RLS
ALTER TABLE public.trip_clients ENABLE ROW LEVEL SECURITY;

-- Admins manage their org's trip_clients
CREATE POLICY "Admins manage org trip_clients"
ON public.trip_clients
FOR ALL
USING (
  (is_admin() AND EXISTS (
    SELECT 1 FROM trips WHERE trips.id = trip_clients.trip_id AND trips.org_id = get_user_org_id()
  )) OR is_super_admin()
);

-- Clients can view their own trip associations
CREATE POLICY "Clients view own trip_clients"
ON public.trip_clients
FOR SELECT
USING (client_id = get_client_id_for_user());

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_clients;
