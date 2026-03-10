-- Drop the old restrictive client policy
DROP POLICY IF EXISTS "Clients view assigned event todos" ON public.event_todos;

-- New policy: clients can see ALL todos on trips they're associated with (primary or secondary contact)
CREATE POLICY "Clients view event todos on their trips"
  ON public.event_todos
  FOR SELECT
  TO authenticated
  USING (
    (EXISTS (
      SELECT 1 FROM public.trips t
      WHERE t.id = event_todos.trip_id
      AND t.client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
    ))
    OR
    (EXISTS (
      SELECT 1 FROM public.trip_clients tc
      WHERE tc.trip_id = event_todos.trip_id
      AND tc.client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
    ))
  );