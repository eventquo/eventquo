
-- Drop the existing client payments RLS policy
DROP POLICY IF EXISTS "Clients view own payments" ON public.payments;

-- Create updated policy that includes secondary contacts via trip_clients
CREATE POLICY "Clients view own payments" ON public.payments
FOR SELECT
USING (
  client_id = get_client_id_for_user()
  OR (
    trip_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.trip_clients tc
      WHERE tc.trip_id = payments.trip_id
      AND tc.client_id = get_client_id_for_user()
    )
  )
);
