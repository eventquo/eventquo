
ALTER TABLE public.partners ADD COLUMN IF NOT EXISTS stripe_coupon_id text;

CREATE INDEX IF NOT EXISTS idx_partner_members_email_lower ON public.partner_members (lower(email));

CREATE OR REPLACE FUNCTION public.get_partner_membership(_email text)
RETURNS TABLE(
  partner_id uuid,
  name text,
  slug text,
  badge_label text,
  badge_color text,
  logo_url text,
  info_title text,
  info_description text,
  discount_percent numeric,
  discount_unit text,
  discount_count integer,
  member_status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.name, p.slug, p.badge_label, p.badge_color, p.logo_url,
         p.info_title, p.info_description,
         p.discount_percent, p.discount_unit, p.discount_count, m.status
  FROM public.partner_members m
  JOIN public.partners p ON p.id = m.partner_id
  WHERE lower(m.email) = lower(coalesce(_email, ''))
    AND m.status = 'active'
    AND p.is_active = true
  ORDER BY p.discount_percent DESC
  LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION public.get_partner_membership(text) TO anon, authenticated, service_role;

-- Links the caller's organization to any partner whose active member list contains their email.
CREATE OR REPLACE FUNCTION public.sync_partner_membership_link(_org_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_partner uuid;
BEGIN
  SELECT email INTO v_email FROM auth.users WHERE id = auth.uid();
  IF v_email IS NULL OR _org_id IS NULL THEN RETURN NULL; END IF;

  IF NOT public.user_is_admin_of_org(auth.uid(), _org_id) THEN RETURN NULL; END IF;

  SELECT m.partner_id INTO v_partner
  FROM public.partner_members m
  JOIN public.partners p ON p.id = m.partner_id
  WHERE lower(m.email) = lower(v_email) AND m.status = 'active' AND p.is_active = true
  ORDER BY p.discount_percent DESC
  LIMIT 1;

  IF v_partner IS NULL THEN RETURN NULL; END IF;

  INSERT INTO public.org_partners (org_id, partner_id, linked_via)
  VALUES (_org_id, v_partner, 'member_list')
  ON CONFLICT DO NOTHING;

  RETURN v_partner;
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_partner_membership_link(uuid) TO authenticated, service_role;
