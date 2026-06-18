
-- 1. Persona preset
INSERT INTO public.persona_presets (name, description, icon, color, enabled_modules, enabled_event_tabs, sidebar_config, hidden_event_cards, is_system, is_hidden)
VALUES (
  'AlterQuo',
  'Officiant workflow for discovery, script writing, vows, license tracking, and ceremony cues.',
  'book-heart',
  '#8b5cf6',
  ARRAY['events','todos','appointments','task_flows'],
  ARRAY['details','discovery','script','vow_vault','license','cue_sheet','rehearsal','script_approval'],
  ARRAY['dashboard','todos','conversations','clients','events','task_flows','forms','payments','appointments'],
  ARRAY['event_budget','event_vendors'],
  true,
  false
);

-- 2. Discovery responses
CREATE TABLE public.officiant_discovery_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  partner text NOT NULL CHECK (partner IN ('couple','partner_a','partner_b')),
  question text NOT NULL,
  answer text,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.officiant_discovery_responses TO authenticated;
GRANT ALL ON public.officiant_discovery_responses TO service_role;
ALTER TABLE public.officiant_discovery_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org admins manage discovery" ON public.officiant_discovery_responses
  FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
CREATE POLICY "Clients view their discovery" ON public.officiant_discovery_responses
  FOR SELECT TO authenticated USING (public.client_has_trip_access(trip_id));
CREATE TRIGGER set_updated_at_officiant_discovery BEFORE UPDATE ON public.officiant_discovery_responses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Ceremony scripts
CREATE TABLE public.ceremony_scripts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  trip_id uuid NOT NULL UNIQUE REFERENCES public.trips(id) ON DELETE CASCADE,
  content_html text DEFAULT '',
  content_text text DEFAULT '',
  version int NOT NULL DEFAULT 1,
  last_edited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ceremony_scripts TO authenticated;
GRANT ALL ON public.ceremony_scripts TO service_role;
ALTER TABLE public.ceremony_scripts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org admins manage ceremony scripts" ON public.ceremony_scripts
  FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
CREATE TRIGGER set_updated_at_ceremony_scripts BEFORE UPDATE ON public.ceremony_scripts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.ceremony_script_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  script_id uuid NOT NULL REFERENCES public.ceremony_scripts(id) ON DELETE CASCADE,
  version int NOT NULL,
  content_html text,
  edited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.ceremony_script_revisions TO authenticated;
GRANT ALL ON public.ceremony_script_revisions TO service_role;
ALTER TABLE public.ceremony_script_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org admins manage script revisions" ON public.ceremony_script_revisions
  FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());

-- 4. Vow submissions
CREATE TABLE public.vow_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  partner_label text NOT NULL,
  submission_token uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  vow_text text,
  submitted_at timestamptz,
  viewed_by_officiant_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vow_submissions TO authenticated;
GRANT ALL ON public.vow_submissions TO service_role;
ALTER TABLE public.vow_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org admins manage vows" ON public.vow_submissions
  FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
-- Clients deliberately CANNOT read vow text directly (privacy between partners)
CREATE TRIGGER set_updated_at_vow_submissions BEFORE UPDATE ON public.vow_submissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.submit_vow(_token uuid, _vow_text text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.vow_submissions
    SET vow_text = _vow_text,
        submitted_at = now(),
        updated_at = now()
  WHERE submission_token = _token;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid vow token'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_vow_submission_meta(_token uuid)
RETURNS TABLE(partner_label text, has_submission boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT partner_label, (vow_text IS NOT NULL AND length(trim(vow_text)) > 0)
  FROM public.vow_submissions WHERE submission_token = _token;
$$;

-- 5. Marriage license checklist
CREATE TABLE public.marriage_license_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  trip_id uuid NOT NULL UNIQUE REFERENCES public.trips(id) ON DELETE CASCADE,
  obtained boolean NOT NULL DEFAULT false,
  obtained_date date,
  bringer_name text,
  witness_1_name text,
  witness_2_name text,
  registry_office text,
  mailed_back_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marriage_license_checklists TO authenticated;
GRANT ALL ON public.marriage_license_checklists TO service_role;
ALTER TABLE public.marriage_license_checklists ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org admins manage license checklist" ON public.marriage_license_checklists
  FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
CREATE TRIGGER set_updated_at_license BEFORE UPDATE ON public.marriage_license_checklists
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6. Cue sheet
CREATE TABLE public.ceremony_cue_sheet_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  sort_order int NOT NULL DEFAULT 0,
  time_offset_seconds int,
  title text NOT NULL,
  cue_type text NOT NULL DEFAULT 'other' CHECK (cue_type IN ('processional','reading','music','vow','ring','pronouncement','recessional','other')),
  notes text,
  assigned_to text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ceremony_cue_sheet_items TO authenticated;
GRANT ALL ON public.ceremony_cue_sheet_items TO service_role;
ALTER TABLE public.ceremony_cue_sheet_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org admins manage cue sheet" ON public.ceremony_cue_sheet_items
  FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
CREATE TRIGGER set_updated_at_cue BEFORE UPDATE ON public.ceremony_cue_sheet_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 7. Rehearsal notes
CREATE TABLE public.rehearsal_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  trip_id uuid NOT NULL UNIQUE REFERENCES public.trips(id) ON DELETE CASCADE,
  processional_order jsonb NOT NULL DEFAULT '[]'::jsonb,
  seating_notes text,
  handoffs jsonb NOT NULL DEFAULT '[]'::jsonb,
  general_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rehearsal_notes TO authenticated;
GRANT ALL ON public.rehearsal_notes TO service_role;
ALTER TABLE public.rehearsal_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org admins manage rehearsal notes" ON public.rehearsal_notes
  FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
CREATE TRIGGER set_updated_at_rehearsal BEFORE UPDATE ON public.rehearsal_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 8. Script approvals
CREATE TABLE public.script_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  approval_token uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  script_snapshot_html text,
  sent_at timestamptz,
  approved_at timestamptz,
  approved_by_name text,
  declined_at timestamptz,
  decline_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.script_approvals TO authenticated;
GRANT ALL ON public.script_approvals TO service_role;
ALTER TABLE public.script_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org admins manage script approvals" ON public.script_approvals
  FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
CREATE TRIGGER set_updated_at_script_approvals BEFORE UPDATE ON public.script_approvals
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.get_script_approval_by_token(_token uuid)
RETURNS TABLE(id uuid, trip_id uuid, script_snapshot_html text, approved_at timestamptz, declined_at timestamptz, approved_by_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, trip_id, script_snapshot_html, approved_at, declined_at, approved_by_name
  FROM public.script_approvals WHERE approval_token = _token;
$$;

CREATE OR REPLACE FUNCTION public.submit_script_decision(_token uuid, _decision text, _name text, _reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _decision NOT IN ('approved','declined') THEN RAISE EXCEPTION 'Invalid decision'; END IF;
  UPDATE public.script_approvals
    SET approved_at = CASE WHEN _decision = 'approved' THEN now() ELSE approved_at END,
        approved_by_name = CASE WHEN _decision = 'approved' THEN _name ELSE approved_by_name END,
        declined_at = CASE WHEN _decision = 'declined' THEN now() ELSE declined_at END,
        decline_reason = CASE WHEN _decision = 'declined' THEN _reason ELSE decline_reason END,
        updated_at = now()
  WHERE approval_token = _token AND approved_at IS NULL AND declined_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid or already-decided token'; END IF;
END;
$$;
