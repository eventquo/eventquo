DROP POLICY IF EXISTS "Admins manage org emails" ON public.emails;
DROP POLICY IF EXISTS "Admins view org emails" ON public.emails;

CREATE POLICY "Admins view org emails"
ON public.emails
FOR SELECT
TO authenticated
USING (
  (
    public.is_admin()
    AND (
      (client_id IS NOT NULL AND EXISTS (
        SELECT 1
        FROM public.clients c
        WHERE c.id = emails.client_id
          AND c.org_id = public.get_user_org_id()
      ))
      OR
      (trip_id IS NOT NULL AND EXISTS (
        SELECT 1
        FROM public.trips t
        WHERE t.id = emails.trip_id
          AND t.org_id = public.get_user_org_id()
      ))
    )
  )
  OR public.is_super_admin()
  OR user_id = auth.uid()
);

DROP POLICY IF EXISTS "Users manage own emails" ON public.emails;
CREATE POLICY "Users manage own emails"
ON public.emails
FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());