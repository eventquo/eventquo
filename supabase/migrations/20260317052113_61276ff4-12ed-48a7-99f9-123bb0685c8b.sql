
CREATE OR REPLACE FUNCTION public.get_all_auth_users()
RETURNS TABLE(
  id uuid,
  email text,
  created_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id, u.email::text, u.created_at, u.email_confirmed_at, u.last_sign_in_at
  FROM auth.users u
  WHERE public.is_super_admin()
  ORDER BY u.created_at DESC;
$$;
