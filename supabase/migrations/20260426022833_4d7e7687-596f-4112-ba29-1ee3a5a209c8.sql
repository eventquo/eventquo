
-- 1. Tighten can_manage_profile to require same org
CREATE OR REPLACE FUNCTION public.can_manage_profile(_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    -- Self can manage own profile
    auth.uid() = _profile_id
    -- Super admins can manage all profiles
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'super_admin'
    )
    -- Org admins can only manage profiles of users that share an org with them
    OR EXISTS (
      SELECT 1
      FROM public.user_roles caller
      JOIN public.user_roles target ON target.org_id = caller.org_id
      WHERE caller.user_id = auth.uid()
        AND caller.role = 'admin'
        AND target.user_id = _profile_id
        AND caller.org_id IS NOT NULL
    );
$$;

-- 2. event_guest_fields: remove anon SELECT, require authenticated
DROP POLICY IF EXISTS "Public can read guest fields" ON public.event_guest_fields;

CREATE POLICY "Authenticated can read guest fields"
  ON public.event_guest_fields
  FOR SELECT
  TO authenticated
  USING (true);

-- 3. org_payment_keys: split policy so api_key is not directly readable.
-- Drop the broad ALL policy, then add scoped policies that exclude SELECT for clients.
DROP POLICY IF EXISTS "Admins can manage their org payment keys" ON public.org_payment_keys;

-- Allow admins to INSERT/UPDATE/DELETE keys for their org (via edge functions/server-side flows),
-- but NO general SELECT policy — the raw api_key must only be read with service-role.
CREATE POLICY "Admins can insert their org payment keys"
  ON public.org_payment_keys
  FOR INSERT
  TO authenticated
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Admins can update their org payment keys"
  ON public.org_payment_keys
  FOR UPDATE
  TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Admins can delete their org payment keys"
  ON public.org_payment_keys
  FOR DELETE
  TO authenticated
  USING (org_id = public.get_user_org_id());

-- Provide a SECURITY DEFINER status function so the UI can check key presence/validity
-- without ever exposing the secret.
CREATE OR REPLACE FUNCTION public.get_org_payment_key_status(_provider text)
RETURNS TABLE(has_key boolean, is_valid boolean, environment text, location_id text, updated_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    true AS has_key,
    k.is_valid,
    k.environment,
    k.location_id,
    k.updated_at
  FROM public.org_payment_keys k
  WHERE k.org_id = public.get_user_org_id()
    AND k.provider = _provider
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_org_payment_key_status(text) TO authenticated;
