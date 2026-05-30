-- Revoke EventQuo CRM admin role from anyone listed as a Partner admin in partner_users.
DELETE FROM public.user_roles ur
USING public.partner_users pu, public.organizations o
WHERE ur.user_id = pu.user_id
  AND ur.role = 'admin'
  AND ur.org_id = o.id
  AND o.name = 'EventQuo CRM';

-- Clear active_org_id for affected partner-admin users so they don't try to land on EventQuo CRM.
UPDATE public.profiles p
SET active_org_id = NULL, updated_at = now()
FROM public.partner_users pu
WHERE p.id = pu.user_id
  AND p.active_org_id IN (SELECT id FROM public.organizations WHERE name = 'EventQuo CRM');