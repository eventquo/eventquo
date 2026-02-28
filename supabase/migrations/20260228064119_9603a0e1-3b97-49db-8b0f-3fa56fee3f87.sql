-- Allow clients to view vendors assigned to their trips (via trip_vendors)
CREATE POLICY "Clients view vendors on their trips"
ON public.vendors
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.trip_vendors tv
    JOIN public.trips t ON t.id = tv.trip_id
    WHERE tv.vendor_id = vendors.id
    AND t.client_id = get_client_id_for_user()
  )
);