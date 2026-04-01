-- Let clients manage custom guest fields on their own events
CREATE POLICY "Clients can manage own event guest fields"
ON public.event_guest_fields
FOR ALL
TO authenticated
USING (
  event_id IN (
    SELECT id FROM public.trips WHERE client_id = public.get_client_id_for_user()
  )
)
WITH CHECK (
  event_id IN (
    SELECT id FROM public.trips WHERE client_id = public.get_client_id_for_user()
  )
);

-- Let clients manage guests on their own events
CREATE POLICY "Clients can manage own event guests"
ON public.event_guests
FOR ALL
TO authenticated
USING (
  event_id IN (
    SELECT id FROM public.trips WHERE client_id = public.get_client_id_for_user()
  )
)
WITH CHECK (
  event_id IN (
    SELECT id FROM public.trips WHERE client_id = public.get_client_id_for_user()
  )
);