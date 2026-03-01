-- Drop and recreate the payments client view policy to support multiple client records per user
DROP POLICY IF EXISTS "Clients view own payments" ON public.payments;

CREATE POLICY "Clients view own payments"
ON public.payments
FOR SELECT
USING (
  (client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid()))
  OR (
    trip_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM trip_clients tc
      WHERE tc.trip_id = payments.trip_id
      AND tc.client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
    )
  )
);