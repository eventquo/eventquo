-- partner_users: link auth users to a partner
CREATE TABLE IF NOT EXISTS public.partner_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  email text NOT NULL,
  full_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partner_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_partner_users_user ON public.partner_users(user_id);
CREATE INDEX IF NOT EXISTS idx_partner_users_partner ON public.partner_users(partner_id);

ALTER TABLE public.partner_users ENABLE ROW LEVEL SECURITY;

-- Helper: get the partner_id for the current user (first link wins)
CREATE OR REPLACE FUNCTION public.get_user_partner_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT partner_id FROM public.partner_users WHERE user_id = auth.uid() LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.is_partner_admin_of(_partner_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.partner_users
    WHERE user_id = auth.uid() AND partner_id = _partner_id
  )
$$;

-- partner_users policies
CREATE POLICY "Super admins manage partner_users"
  ON public.partner_users FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Partner admins view own links"
  ON public.partner_users FOR SELECT
  USING (user_id = auth.uid() OR public.is_partner_admin_of(partner_id));

-- Extend partner_members policies
CREATE POLICY "Partner admins manage own members"
  ON public.partner_members FOR ALL
  USING (public.is_partner_admin_of(partner_id))
  WITH CHECK (public.is_partner_admin_of(partner_id));

-- Extend partner_students policies
CREATE POLICY "Partner admins manage own students"
  ON public.partner_students FOR ALL
  USING (public.is_partner_admin_of(partner_id))
  WITH CHECK (public.is_partner_admin_of(partner_id));

-- Partner admins read their partner record
CREATE POLICY "Partner admins read own partner"
  ON public.partners FOR SELECT
  USING (public.is_partner_admin_of(id));
