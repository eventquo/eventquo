CREATE POLICY "Clients can complete their event todos"
ON public.event_todos
FOR UPDATE
TO authenticated
USING (
  (EXISTS (
    SELECT 1 FROM trips t
    WHERE t.id = event_todos.trip_id
    AND t.client_id IN (SELECT id FROM clients WHERE user_id = auth.uid())
  ))
  OR
  (EXISTS (
    SELECT 1 FROM trip_clients tc
    WHERE tc.trip_id = event_todos.trip_id
    AND tc.client_id IN (SELECT id FROM clients WHERE user_id = auth.uid())
  ))
)
WITH CHECK (
  (EXISTS (
    SELECT 1 FROM trips t
    WHERE t.id = event_todos.trip_id
    AND t.client_id IN (SELECT id FROM clients WHERE user_id = auth.uid())
  ))
  OR
  (EXISTS (
    SELECT 1 FROM trip_clients tc
    WHERE tc.trip_id = event_todos.trip_id
    AND tc.client_id IN (SELECT id FROM clients WHERE user_id = auth.uid())
  ))
);