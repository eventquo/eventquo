-- Allow a user to hold the same role in multiple orgs (needed for multi-org admins)
ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_role_key;

-- Replace with composite uniqueness that includes org_id
CREATE UNIQUE INDEX IF NOT EXISTS user_roles_user_role_org_uniq
  ON public.user_roles (user_id, role, COALESCE(org_id, '00000000-0000-0000-0000-000000000000'::uuid));