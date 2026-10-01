ALTER TABLE public.connected_email_accounts ADD COLUMN IF NOT EXISTS share_with_org boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.can_access_shared_email_account(_account_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.connected_email_accounts a
    WHERE a.id = _account_id
      AND (
        a.user_id = auth.uid()
        OR (a.share_with_org AND EXISTS (
          SELECT 1 FROM public.user_roles r1
          JOIN public.user_roles r2 ON r2.org_id = r1.org_id
          WHERE r1.user_id = a.user_id AND r2.user_id = auth.uid() AND r1.org_id IS NOT NULL
        ))
      )
  );
$$;

DROP POLICY IF EXISTS "Admins view org emails" ON public.emails;
DROP POLICY IF EXISTS "Admins update org emails" ON public.emails;
DROP POLICY IF EXISTS "Admins delete org emails" ON public.emails;
DROP POLICY IF EXISTS "Users view own emails" ON public.emails;

CREATE POLICY "Users view own emails" ON public.emails FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Team views shared inbox emails" ON public.emails FOR SELECT TO authenticated
  USING (account_id IS NOT NULL AND public.can_access_shared_email_account(account_id));
CREATE POLICY "Team updates shared inbox emails" ON public.emails FOR UPDATE TO authenticated
  USING (account_id IS NOT NULL AND public.can_access_shared_email_account(account_id))
  WITH CHECK (account_id IS NOT NULL AND public.can_access_shared_email_account(account_id));
CREATE POLICY "Team deletes shared inbox emails" ON public.emails FOR DELETE TO authenticated
  USING (account_id IS NOT NULL AND public.can_access_shared_email_account(account_id));

DROP POLICY IF EXISTS "Owner views message folders" ON public.email_message_folders;
CREATE POLICY "Owner views message folders" ON public.email_message_folders FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.emails e WHERE e.id = email_message_folders.email_id
    AND (e.user_id = auth.uid() OR (e.account_id IS NOT NULL AND public.can_access_shared_email_account(e.account_id)))));

CREATE POLICY "Team views shared email accounts" ON public.connected_email_accounts FOR SELECT TO authenticated
  USING (share_with_org AND public.can_access_shared_email_account(id));