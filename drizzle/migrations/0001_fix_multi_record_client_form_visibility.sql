CREATE OR REPLACE FUNCTION public.client_owns_client_record(_client_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.clients c
    WHERE c.id = _client_id
      AND c.user_id = (SELECT auth.uid())
  );
$$;

GRANT EXECUTE ON FUNCTION public.client_owns_client_record(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.client_owns_client_record(uuid) TO service_role;

DROP POLICY IF EXISTS "Clients view own trips" ON public.trips;
CREATE POLICY "Clients view own trips"
ON public.trips
FOR SELECT
TO authenticated
USING (public.client_has_trip_access(id));

DROP POLICY IF EXISTS "Clients view own trip_clients" ON public.trip_clients;
CREATE POLICY "Clients view own trip_clients"
ON public.trip_clients
FOR SELECT
TO authenticated
USING (public.client_has_trip_access(trip_id));

DROP POLICY IF EXISTS "Clients view own trip forms" ON public.trip_forms;
CREATE POLICY "Clients view own trip forms"
ON public.trip_forms
FOR SELECT
TO authenticated
USING (public.client_has_trip_access(trip_id));

DROP POLICY IF EXISTS "Clients view forms on their events" ON public.forms;
CREATE POLICY "Clients view forms on their events"
ON public.forms
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.trip_forms tf
    WHERE tf.form_id = forms.id
      AND public.client_has_trip_access(tf.trip_id)
  )
);

DROP POLICY IF EXISTS "Clients view own submissions" ON public.form_submissions;
CREATE POLICY "Clients view own submissions"
ON public.form_submissions
FOR SELECT
TO authenticated
USING (public.client_owns_client_record(client_id));

DROP POLICY IF EXISTS "Clients update own submissions" ON public.form_submissions;
CREATE POLICY "Clients update own submissions"
ON public.form_submissions
FOR UPDATE
TO authenticated
USING (public.client_owns_client_record(client_id))
WITH CHECK (public.client_owns_client_record(client_id));