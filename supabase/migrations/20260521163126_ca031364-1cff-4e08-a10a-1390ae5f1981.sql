
-- =========================================
-- PARTNERS
-- =========================================
CREATE TABLE public.partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  code text NOT NULL UNIQUE,
  logo_url text,
  badge_label text NOT NULL DEFAULT 'Approved',
  badge_color text NOT NULL DEFAULT '#3b82f6',
  info_title text,
  info_description text,
  info_logo_url text,
  referrer_id uuid REFERENCES public.referrers(id) ON DELETE SET NULL,
  discount_percent numeric NOT NULL DEFAULT 0,
  discount_unit text NOT NULL DEFAULT 'lifetime', -- 'months' | 'years' | 'lifetime'
  discount_count integer NOT NULL DEFAULT 0,
  discount_eligibility text NOT NULL DEFAULT 'all_referrals', -- 'all_referrals' | 'active_members_only'
  student_program_enabled boolean NOT NULL DEFAULT false,
  student_free_months integer NOT NULL DEFAULT 0,
  student_after_percent numeric NOT NULL DEFAULT 0,
  student_after_unit text NOT NULL DEFAULT 'months',
  student_after_count integer NOT NULL DEFAULT 0,
  members_portal_enabled boolean NOT NULL DEFAULT false,
  students_portal_enabled boolean NOT NULL DEFAULT false,
  featured_on_homepage boolean NOT NULL DEFAULT false,
  homepage_sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_partners_referrer ON public.partners(referrer_id);
CREATE INDEX idx_partners_featured ON public.partners(featured_on_homepage, homepage_sort_order);

ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage partners"
ON public.partners FOR ALL TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE POLICY "Public can read active partners"
ON public.partners FOR SELECT
USING (is_active = true);

CREATE TRIGGER update_partners_updated_at
BEFORE UPDATE ON public.partners
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================================
-- PARTNER MEMBERS
-- =========================================
CREATE TABLE public.partner_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  status text NOT NULL DEFAULT 'active', -- 'active' | 'inactive'
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partner_id, email)
);

CREATE INDEX idx_partner_members_email ON public.partner_members(lower(email));

ALTER TABLE public.partner_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage partner members"
ON public.partner_members FOR ALL TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE TRIGGER update_partner_members_updated_at
BEFORE UPDATE ON public.partner_members
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================================
-- PARTNER STUDENTS
-- =========================================
CREATE TABLE public.partner_students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  status text NOT NULL DEFAULT 'registered', -- 'registered' | 'enrolled' | 'graduated'
  school text,
  cohort text,
  expected_graduation_date date,
  actual_graduation_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (partner_id, email)
);

CREATE INDEX idx_partner_students_email ON public.partner_students(lower(email));

ALTER TABLE public.partner_students ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage partner students"
ON public.partner_students FOR ALL TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE TRIGGER update_partner_students_updated_at
BEFORE UPDATE ON public.partner_students
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================================
-- ORG <-> PARTNER LINK
-- =========================================
CREATE TABLE public.org_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  partner_id uuid NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  linked_via text NOT NULL DEFAULT 'manual', -- 'manual' | 'referral'
  linked_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, partner_id)
);

CREATE INDEX idx_org_partners_org ON public.org_partners(org_id);
CREATE INDEX idx_org_partners_partner ON public.org_partners(partner_id);

ALTER TABLE public.org_partners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage org_partners"
ON public.org_partners FOR ALL TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE POLICY "Org admins read own org_partners"
ON public.org_partners FOR SELECT TO authenticated
USING (public.is_admin() AND org_id = public.get_user_org_id());

-- =========================================
-- TEMPLATE TABLE ADDITIONS
-- =========================================
ALTER TABLE public.event_task_templates
  ADD COLUMN partner_id uuid REFERENCES public.partners(id) ON DELETE SET NULL,
  ADD COLUMN visible_to_all boolean NOT NULL DEFAULT false,
  ALTER COLUMN org_id DROP NOT NULL;

CREATE INDEX idx_event_task_templates_partner ON public.event_task_templates(partner_id);

ALTER TABLE public.agreement_templates
  ADD COLUMN partner_id uuid REFERENCES public.partners(id) ON DELETE SET NULL,
  ADD COLUMN visible_to_all boolean NOT NULL DEFAULT false;

CREATE INDEX idx_agreement_templates_partner ON public.agreement_templates(partner_id);

ALTER TABLE public.message_templates
  ADD COLUMN partner_id uuid REFERENCES public.partners(id) ON DELETE SET NULL,
  ADD COLUMN visible_to_all boolean NOT NULL DEFAULT false;

CREATE INDEX idx_message_templates_partner ON public.message_templates(partner_id);

ALTER TABLE public.itinerary_templates
  ADD COLUMN partner_id uuid REFERENCES public.partners(id) ON DELETE SET NULL,
  ADD COLUMN visible_to_all boolean NOT NULL DEFAULT false,
  ALTER COLUMN org_id DROP NOT NULL,
  ALTER COLUMN created_by DROP NOT NULL;

CREATE INDEX idx_itinerary_templates_partner ON public.itinerary_templates(partner_id);

-- =========================================
-- HELPER FUNCTIONS
-- =========================================
CREATE OR REPLACE FUNCTION public.is_active_partner_member(_email text, _partner_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.partner_members
    WHERE partner_id = _partner_id
      AND lower(email) = lower(_email)
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.get_org_partner_ids(_org_id uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT partner_id FROM public.org_partners WHERE org_id = _org_id;
$$;

-- =========================================
-- EXTEND TEMPLATE RLS to allow partner templates
-- =========================================

-- event_task_templates
DROP POLICY IF EXISTS "Admins manage own org task templates" ON public.event_task_templates;
CREATE POLICY "Admins manage own org task templates"
ON public.event_task_templates FOR ALL TO authenticated
USING (
  (org_id IS NOT NULL AND org_id = public.get_user_org_id())
  OR public.is_super_admin()
)
WITH CHECK (
  (org_id IS NOT NULL AND org_id = public.get_user_org_id())
  OR public.is_super_admin()
);

CREATE POLICY "View partner task templates"
ON public.event_task_templates FOR SELECT TO authenticated
USING (
  partner_id IS NOT NULL
  AND (
    visible_to_all = true
    OR partner_id IN (SELECT public.get_org_partner_ids(public.get_user_org_id()))
  )
);

-- agreement_templates
CREATE POLICY "View partner agreement templates"
ON public.agreement_templates FOR SELECT TO authenticated
USING (
  partner_id IS NOT NULL
  AND (
    visible_to_all = true
    OR partner_id IN (SELECT public.get_org_partner_ids(public.get_user_org_id()))
  )
);

-- message_templates
CREATE POLICY "View partner message templates"
ON public.message_templates FOR SELECT TO authenticated
USING (
  partner_id IS NOT NULL
  AND (
    visible_to_all = true
    OR partner_id IN (SELECT public.get_org_partner_ids(public.get_user_org_id()))
  )
);

-- itinerary_templates
CREATE POLICY "View partner itinerary templates"
ON public.itinerary_templates FOR SELECT TO authenticated
USING (
  partner_id IS NOT NULL
  AND (
    visible_to_all = true
    OR partner_id IN (SELECT public.get_org_partner_ids(public.get_user_org_id()))
  )
);

-- =========================================
-- AUTO-LINK org via referrer -> partner
-- =========================================
CREATE OR REPLACE FUNCTION public.link_org_partner_via_referrer()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_partner_id uuid;
BEGIN
  -- referrals table has columns: org_id, referrer_id
  SELECT p.id INTO v_partner_id
  FROM public.partners p
  WHERE p.referrer_id = NEW.referrer_id
    AND p.is_active = true
  LIMIT 1;

  IF v_partner_id IS NOT NULL AND NEW.org_id IS NOT NULL THEN
    INSERT INTO public.org_partners (org_id, partner_id, linked_via)
    VALUES (NEW.org_id, v_partner_id, 'referral')
    ON CONFLICT (org_id, partner_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'referrals' AND column_name = 'org_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'referrals' AND column_name = 'referrer_id'
  ) THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_link_org_partner_via_referrer ON public.referrals';
    EXECUTE 'CREATE TRIGGER trg_link_org_partner_via_referrer AFTER INSERT ON public.referrals FOR EACH ROW EXECUTE FUNCTION public.link_org_partner_via_referrer()';
  END IF;
END $$;
