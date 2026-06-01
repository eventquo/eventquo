
-- =========================================================
-- support_reps (created first so helper fn can reference it)
-- =========================================================
CREATE TABLE public.support_reps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  display_name text NOT NULL,
  email text NOT NULL,
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.support_reps TO authenticated;
GRANT ALL ON public.support_reps TO service_role;
ALTER TABLE public.support_reps ENABLE ROW LEVEL SECURITY;
CREATE POLICY "support_reps super admin manage" ON public.support_reps
  FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY "support_reps authenticated read" ON public.support_reps
  FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.support_is_rep(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.support_reps WHERE user_id = _uid AND is_active = true);
$$;

-- =========================================================
-- support_rep_assignments
-- =========================================================
CREATE TABLE public.support_rep_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid REFERENCES public.partners(id) ON DELETE CASCADE,
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  rep_user_id uuid NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (partner_id IS NOT NULL OR org_id IS NOT NULL)
);
CREATE UNIQUE INDEX idx_support_rep_partner_unique
  ON public.support_rep_assignments(partner_id) WHERE partner_id IS NOT NULL AND org_id IS NULL;
CREATE UNIQUE INDEX idx_support_rep_org_unique
  ON public.support_rep_assignments(org_id) WHERE org_id IS NOT NULL;
GRANT SELECT ON public.support_rep_assignments TO authenticated;
GRANT ALL ON public.support_rep_assignments TO service_role;
ALTER TABLE public.support_rep_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "support_rep_assignments super admin manage" ON public.support_rep_assignments
  FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- =========================================================
-- support_sla_policies
-- =========================================================
CREATE TABLE public.support_sla_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  priority text NOT NULL CHECK (priority IN ('low','normal','high','urgent')),
  first_response_minutes int NOT NULL DEFAULT 240,
  resolution_minutes int NOT NULL DEFAULT 2880,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.support_sla_policies TO authenticated;
GRANT ALL ON public.support_sla_policies TO service_role;
ALTER TABLE public.support_sla_policies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "support_sla super admin manage" ON public.support_sla_policies
  FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY "support_sla authenticated read" ON public.support_sla_policies
  FOR SELECT TO authenticated USING (true);

INSERT INTO public.support_sla_policies (name, priority, first_response_minutes, resolution_minutes, is_default) VALUES
  ('Low — Default', 'low', 480, 5760, true),
  ('Normal — Default', 'normal', 240, 2880, true),
  ('High — Default', 'high', 60, 1440, true),
  ('Urgent — Default', 'urgent', 30, 480, true);

-- =========================================================
-- support_canned_responses
-- =========================================================
CREATE TABLE public.support_canned_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  body_html text NOT NULL,
  shared boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.support_canned_responses TO authenticated;
GRANT ALL ON public.support_canned_responses TO service_role;
ALTER TABLE public.support_canned_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "canned super or rep manage" ON public.support_canned_responses
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.support_is_rep(auth.uid()))
  WITH CHECK (public.is_super_admin() OR public.support_is_rep(auth.uid()));

INSERT INTO public.support_canned_responses (name, body_html) VALUES
  ('Greeting', '<p>Hi there,</p><p>Thanks for reaching out — happy to help!</p>'),
  ('Investigating', '<p>Thanks for the details. We''re investigating and will follow up shortly.</p>'),
  ('Resolved', '<p>This should now be resolved. Please let us know if anything else comes up.</p>');

-- =========================================================
-- support_tickets
-- =========================================================
CREATE SEQUENCE public.support_ticket_number_seq START 1000;

CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number bigint NOT NULL UNIQUE DEFAULT nextval('public.support_ticket_number_seq'),
  org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  partner_id uuid REFERENCES public.partners(id) ON DELETE SET NULL,
  requester_user_id uuid,
  requester_email text NOT NULL,
  requester_name text,
  requester_role text NOT NULL DEFAULT 'admin' CHECK (requester_role IN ('admin','partner_admin','client','vendor','staff','other')),
  subject text NOT NULL,
  description_html text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','on_hold','resolved','closed')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  source text NOT NULL DEFAULT 'portal' CHECK (source IN ('portal','email','chat','api')),
  category text,
  tags text[] NOT NULL DEFAULT '{}',
  assigned_rep_id uuid,
  sla_policy_id uuid REFERENCES public.support_sla_policies(id) ON DELETE SET NULL,
  first_response_due_at timestamptz,
  resolution_due_at timestamptz,
  first_responded_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  external_message_id text,
  csat_token uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_support_tickets_status ON public.support_tickets(status);
CREATE INDEX idx_support_tickets_rep ON public.support_tickets(assigned_rep_id);
CREATE INDEX idx_support_tickets_org ON public.support_tickets(org_id);
CREATE INDEX idx_support_tickets_partner ON public.support_tickets(partner_id);
CREATE INDEX idx_support_tickets_requester ON public.support_tickets(requester_user_id);
CREATE INDEX idx_support_tickets_email ON public.support_tickets(lower(requester_email));

GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO authenticated;
GRANT ALL ON public.support_tickets TO service_role;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tickets super admin all" ON public.support_tickets
  FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY "tickets rep read" ON public.support_tickets
  FOR SELECT TO authenticated USING (public.support_is_rep(auth.uid()));
CREATE POLICY "tickets rep update" ON public.support_tickets
  FOR UPDATE TO authenticated
  USING (public.support_is_rep(auth.uid())) WITH CHECK (public.support_is_rep(auth.uid()));
CREATE POLICY "tickets requester read" ON public.support_tickets
  FOR SELECT TO authenticated USING (requester_user_id = auth.uid());
CREATE POLICY "tickets requester insert" ON public.support_tickets
  FOR INSERT TO authenticated WITH CHECK (requester_user_id = auth.uid());

-- =========================================================
-- support_ticket_messages
-- =========================================================
CREATE TABLE public.support_ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_user_id uuid,
  author_name text,
  author_email text,
  author_role text NOT NULL CHECK (author_role IN ('rep','super_admin','admin','partner_admin','client','vendor','staff','system','other')),
  body_html text NOT NULL,
  is_internal_note boolean NOT NULL DEFAULT false,
  email_message_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_support_messages_ticket ON public.support_ticket_messages(ticket_id, created_at);
GRANT SELECT, INSERT ON public.support_ticket_messages TO authenticated;
GRANT ALL ON public.support_ticket_messages TO service_role;
ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "messages super admin all" ON public.support_ticket_messages
  FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY "messages rep all" ON public.support_ticket_messages
  FOR ALL TO authenticated
  USING (public.support_is_rep(auth.uid())) WITH CHECK (public.support_is_rep(auth.uid()));
CREATE POLICY "messages requester read public" ON public.support_ticket_messages
  FOR SELECT TO authenticated
  USING (
    is_internal_note = false
    AND EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = support_ticket_messages.ticket_id AND t.requester_user_id = auth.uid())
  );
CREATE POLICY "messages requester insert" ON public.support_ticket_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    is_internal_note = false
    AND author_user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = support_ticket_messages.ticket_id AND t.requester_user_id = auth.uid())
  );

-- =========================================================
-- support_ticket_attachments
-- =========================================================
CREATE TABLE public.support_ticket_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  message_id uuid REFERENCES public.support_ticket_messages(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.support_ticket_attachments TO authenticated;
GRANT ALL ON public.support_ticket_attachments TO service_role;
ALTER TABLE public.support_ticket_attachments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "attachments super or rep" ON public.support_ticket_attachments
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.support_is_rep(auth.uid()))
  WITH CHECK (public.is_super_admin() OR public.support_is_rep(auth.uid()));
CREATE POLICY "attachments requester read" ON public.support_ticket_attachments
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = support_ticket_attachments.ticket_id AND t.requester_user_id = auth.uid()));
CREATE POLICY "attachments requester insert" ON public.support_ticket_attachments
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = support_ticket_attachments.ticket_id AND t.requester_user_id = auth.uid()));

-- =========================================================
-- support_csat_ratings
-- =========================================================
CREATE TABLE public.support_csat_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL UNIQUE REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  submitted_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.support_csat_ratings TO authenticated;
GRANT ALL ON public.support_csat_ratings TO service_role;
ALTER TABLE public.support_csat_ratings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "csat super or rep read" ON public.support_csat_ratings
  FOR SELECT TO authenticated
  USING (public.is_super_admin() OR public.support_is_rep(auth.uid()));

-- =========================================================
-- Resolver
-- =========================================================
CREATE OR REPLACE FUNCTION public.support_resolve_rep(_org_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_rep uuid; v_partner uuid;
BEGIN
  IF _org_id IS NOT NULL THEN
    SELECT rep_user_id INTO v_rep FROM public.support_rep_assignments WHERE org_id = _org_id LIMIT 1;
    IF v_rep IS NOT NULL THEN RETURN v_rep; END IF;
    SELECT partner_id INTO v_partner FROM public.org_partners WHERE org_id = _org_id ORDER BY created_at ASC LIMIT 1;
    IF v_partner IS NOT NULL THEN
      SELECT rep_user_id INTO v_rep FROM public.support_rep_assignments WHERE partner_id = v_partner AND org_id IS NULL LIMIT 1;
      IF v_rep IS NOT NULL THEN RETURN v_rep; END IF;
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.support_ticket_before_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_policy public.support_sla_policies%ROWTYPE;
BEGIN
  IF NEW.partner_id IS NULL AND NEW.org_id IS NOT NULL THEN
    SELECT partner_id INTO NEW.partner_id FROM public.org_partners WHERE org_id = NEW.org_id ORDER BY created_at ASC LIMIT 1;
  END IF;
  IF NEW.assigned_rep_id IS NULL THEN
    NEW.assigned_rep_id := public.support_resolve_rep(NEW.org_id);
  END IF;
  IF NEW.sla_policy_id IS NULL THEN
    SELECT * INTO v_policy FROM public.support_sla_policies WHERE priority = NEW.priority AND is_default = true LIMIT 1;
    IF FOUND THEN
      NEW.sla_policy_id := v_policy.id;
      NEW.first_response_due_at := COALESCE(NEW.first_response_due_at, now() + make_interval(mins => v_policy.first_response_minutes));
      NEW.resolution_due_at := COALESCE(NEW.resolution_due_at, now() + make_interval(mins => v_policy.resolution_minutes));
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_support_tickets_before_insert
  BEFORE INSERT ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.support_ticket_before_insert();

CREATE TRIGGER trg_support_tickets_updated
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.support_message_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.is_internal_note = false AND NEW.author_role IN ('rep','super_admin') THEN
    UPDATE public.support_tickets
       SET first_responded_at = COALESCE(first_responded_at, now()),
           status = CASE WHEN status = 'open' THEN 'pending' ELSE status END,
           updated_at = now()
     WHERE id = NEW.ticket_id;
  ELSIF NEW.is_internal_note = false AND NEW.author_role NOT IN ('rep','super_admin') THEN
    UPDATE public.support_tickets
       SET status = CASE WHEN status IN ('pending','resolved') THEN 'open' ELSE status END,
           updated_at = now()
     WHERE id = NEW.ticket_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_support_messages_after_insert
  AFTER INSERT ON public.support_ticket_messages
  FOR EACH ROW EXECUTE FUNCTION public.support_message_after_insert();

CREATE OR REPLACE FUNCTION public.support_submit_csat(_token uuid, _rating int, _comment text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF _rating < 1 OR _rating > 5 THEN RAISE EXCEPTION 'Invalid rating'; END IF;
  SELECT id INTO v_id FROM public.support_tickets WHERE csat_token = _token;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Ticket not found'; END IF;
  INSERT INTO public.support_csat_ratings (ticket_id, rating, comment)
    VALUES (v_id, _rating, _comment)
    ON CONFLICT (ticket_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, submitted_at = now();
END;
$$;
GRANT EXECUTE ON FUNCTION public.support_submit_csat(uuid, int, text) TO anon, authenticated;

-- Storage bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('support-attachments', 'support-attachments', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "support attachments super or rep read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'support-attachments' AND (public.is_super_admin() OR public.support_is_rep(auth.uid())));
CREATE POLICY "support attachments super or rep write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'support-attachments' AND (public.is_super_admin() OR public.support_is_rep(auth.uid())));
CREATE POLICY "support attachments requester read own" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'support-attachments'
    AND EXISTS (
      SELECT 1 FROM public.support_ticket_attachments a
      JOIN public.support_tickets t ON t.id = a.ticket_id
      WHERE a.file_path = storage.objects.name AND t.requester_user_id = auth.uid()
    )
  );
CREATE POLICY "support attachments requester upload own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'support-attachments'
    AND (storage.foldername(name))[1]::uuid IN (SELECT id FROM public.support_tickets WHERE requester_user_id = auth.uid())
  );
