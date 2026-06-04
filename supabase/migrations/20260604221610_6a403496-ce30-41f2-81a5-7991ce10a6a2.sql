DROP POLICY IF EXISTS "Admins update org emails" ON public.emails;
CREATE POLICY "Admins update org emails"
  ON public.emails
  FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    AND public.get_user_org_id() IS NOT NULL
    AND public.user_is_admin_of_org(user_id, public.get_user_org_id())
  )
  WITH CHECK (
    public.is_admin()
    AND public.get_user_org_id() IS NOT NULL
    AND public.user_is_admin_of_org(user_id, public.get_user_org_id())
  );

DROP POLICY IF EXISTS "Admins delete org emails" ON public.emails;
CREATE POLICY "Admins delete org emails"
  ON public.emails
  FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    AND public.get_user_org_id() IS NOT NULL
    AND public.user_is_admin_of_org(user_id, public.get_user_org_id())
  );