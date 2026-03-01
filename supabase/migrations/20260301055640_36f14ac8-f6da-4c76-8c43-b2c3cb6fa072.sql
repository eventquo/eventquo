-- Fix: the USING clause also applies to the new row by default.
-- We need a separate WITH CHECK that allows the resulting 'signed' status.
DROP POLICY IF EXISTS "Clients sign agreements" ON public.agreements;

CREATE POLICY "Clients sign agreements"
ON public.agreements
FOR UPDATE
USING (
  (status = 'sent') AND (
    EXISTS (
      SELECT 1 FROM trips t
      WHERE t.id = agreements.trip_id
      AND t.client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM trip_clients tc
      WHERE tc.trip_id = agreements.trip_id
      AND tc.client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
    )
  )
)
WITH CHECK (
  (status = 'signed') AND (
    EXISTS (
      SELECT 1 FROM trips t
      WHERE t.id = agreements.trip_id
      AND t.client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM trip_clients tc
      WHERE tc.trip_id = agreements.trip_id
      AND tc.client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
    )
  )
);