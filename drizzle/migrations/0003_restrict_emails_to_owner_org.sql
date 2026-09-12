-- Remove cross-org contact links created by unscoped contact matching
UPDATE public.emails e
SET client_id = NULL
FROM public.clients c
WHERE c.id = e.client_id
  AND NOT public.user_is_admin_of_org(e.user_id, c.org_id);

-- Admins may only access mailbox rows owned by admins of their own organization
DROP POLICY IF EXISTS "Admins view org emails" ON public.emails;
CREATE POLICY "Admins view org emails"
ON public.emails FOR SELECT
USING (
  is_admin()
  AND get_user_org_id() IS NOT NULL
  AND user_is_admin_of_org(user_id, get_user_org_id())
);
