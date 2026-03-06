
-- Fix vendors policy on clients: restrict to authenticated role
DROP POLICY IF EXISTS "Vendors view trip clients" ON public.clients;
CREATE POLICY "Vendors view trip clients" ON public.clients
FOR SELECT TO authenticated
USING (is_vendor() AND (EXISTS ( SELECT 1
   FROM trips t
  WHERE ((t.client_id = clients.id) AND vendor_has_trip_access(t.id)))));
