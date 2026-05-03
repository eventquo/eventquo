
-- Strictly scope emails to the active org of the viewer.
-- Visibility rules:
--  * The email's owning user (user_id) must be an admin of the viewer's current org, OR
--  * The email is linked to a client/trip in the viewer's org.
-- Super admins no longer get a global bypass on this table — they must use impersonation.

DROP POLICY IF EXISTS "Admins view org emails" ON public.emails;
DROP POLICY IF EXISTS "Users view own emails" ON public.emails;

-- Helper: does a given user belong to an org as admin?
CREATE OR REPLACE FUNCTION public.user_is_admin_of_org(_user_id uuid, _org_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'admin' AND org_id = _org_id
  );
$$;

CREATE POLICY "Admins view org emails"
ON public.emails
FOR SELECT
TO authenticated
USING (
  is_admin()
  AND get_user_org_id() IS NOT NULL
  AND (
    -- email owner is an admin of the same org as the viewer
    public.user_is_admin_of_org(emails.user_id, get_user_org_id())
    OR (
      client_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.clients c
        WHERE c.id = emails.client_id AND c.org_id = get_user_org_id()
      )
    )
    OR (
      trip_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.trips t
        WHERE t.id = emails.trip_id AND t.org_id = get_user_org_id()
      )
    )
  )
);

-- Non-admin users still see only their own emails
CREATE POLICY "Users view own emails"
ON public.emails
FOR SELECT
TO authenticated
USING (user_id = auth.uid() AND NOT is_admin());
