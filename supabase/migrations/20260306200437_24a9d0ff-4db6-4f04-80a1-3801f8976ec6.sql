
-- Payment terms templates table
CREATE TABLE public.payment_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  label text NOT NULL,
  deposit_percent numeric NOT NULL DEFAULT 30,
  balance_due_days integer NOT NULL DEFAULT 30,
  description text,
  is_default boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_terms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org payment terms" ON public.payment_terms
FOR ALL TO authenticated
USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Booking links table
CREATE TABLE public.booking_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  org_id uuid,
  token text NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex'),
  payment_term_id uuid REFERENCES public.payment_terms(id),
  agreement_template_id uuid REFERENCES public.agreement_templates(id),
  form_id uuid REFERENCES public.forms(id),
  appendix_enabled boolean NOT NULL DEFAULT false,
  appendix_title text DEFAULT 'Schedule A',
  appendix_body text,
  status text NOT NULL DEFAULT 'active',
  created_by uuid NOT NULL,
  viewed_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(token)
);

ALTER TABLE public.booking_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org booking links" ON public.booking_links
FOR ALL TO authenticated
USING ((is_admin() AND (EXISTS (SELECT 1 FROM trips t WHERE t.id = booking_links.trip_id AND t.org_id = get_user_org_id()))) OR is_super_admin())
WITH CHECK ((is_admin() AND (EXISTS (SELECT 1 FROM trips t WHERE t.id = booking_links.trip_id AND t.org_id = get_user_org_id()))) OR is_super_admin());

-- Public read for booking wizard (token-based access handled in edge function)
CREATE POLICY "Public read booking links by token" ON public.booking_links
FOR SELECT TO anon, authenticated
USING (status = 'active');

-- Set org_id triggers
CREATE TRIGGER set_payment_terms_org_id BEFORE INSERT ON public.payment_terms
FOR EACH ROW EXECUTE FUNCTION set_org_id();

CREATE TRIGGER set_booking_links_org_id BEFORE INSERT ON public.booking_links
FOR EACH ROW EXECUTE FUNCTION set_org_id();

-- Updated_at triggers
CREATE TRIGGER update_payment_terms_updated_at BEFORE UPDATE ON public.payment_terms
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_booking_links_updated_at BEFORE UPDATE ON public.booking_links
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
