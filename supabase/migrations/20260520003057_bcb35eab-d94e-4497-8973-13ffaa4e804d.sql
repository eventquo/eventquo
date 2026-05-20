
-- Proposals
CREATE TABLE public.proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  contact_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT 'Untitled Proposal',
  status text NOT NULL DEFAULT 'draft', -- draft|sent|viewed|approved|declined|expired
  cover_note text,
  terms text,
  currency text NOT NULL DEFAULT 'usd',
  subtotal numeric NOT NULL DEFAULT 0,
  tax_rate numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  public_token text UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(18), 'hex'),
  expires_at timestamptz,
  sent_at timestamptz,
  viewed_at timestamptz,
  approved_at timestamptz,
  declined_at timestamptz,
  approved_by_name text,
  approved_by_ip text,
  decline_reason text,
  converted_event_id uuid REFERENCES public.trips(id) ON DELETE SET NULL,
  package_id uuid,
  event_type_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_proposals_org ON public.proposals(org_id);
CREATE INDEX idx_proposals_contact ON public.proposals(contact_id);
CREATE INDEX idx_proposals_token ON public.proposals(public_token);

ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own org proposals" ON public.proposals
  FOR ALL TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

CREATE TRIGGER trg_proposals_updated_at BEFORE UPDATE ON public.proposals
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_proposals_set_org BEFORE INSERT ON public.proposals
FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

-- Line items
CREATE TABLE public.proposal_line_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES public.proposals(id) ON DELETE CASCADE,
  sort_order int NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  subtotal numeric NOT NULL DEFAULT 0,
  is_optional boolean NOT NULL DEFAULT false,
  client_accepted boolean NOT NULL DEFAULT true,
  source_addon_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_proposal_line_items_proposal ON public.proposal_line_items(proposal_id);
ALTER TABLE public.proposal_line_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage line items of own proposals" ON public.proposal_line_items
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.proposals p
    WHERE p.id = proposal_id
      AND ((is_admin() AND p.org_id = get_user_org_id()) OR is_super_admin())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.proposals p
    WHERE p.id = proposal_id
      AND ((is_admin() AND p.org_id = get_user_org_id()) OR is_super_admin())
  ));

-- Activity log
CREATE TABLE public.proposal_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES public.proposals(id) ON DELETE CASCADE,
  event text NOT NULL, -- sent|viewed|approved|declined|commented|converted|edited
  actor text, -- 'admin'|'client'|email
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_proposal_activity_proposal ON public.proposal_activity(proposal_id);
ALTER TABLE public.proposal_activity ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read activity of own proposals" ON public.proposal_activity
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.proposals p
    WHERE p.id = proposal_id
      AND ((is_admin() AND p.org_id = get_user_org_id()) OR is_super_admin())
  ));

CREATE POLICY "Admins insert activity for own proposals" ON public.proposal_activity
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.proposals p
    WHERE p.id = proposal_id
      AND ((is_admin() AND p.org_id = get_user_org_id()) OR is_super_admin())
  ));

-- Public lookup RPC (no auth, by token)
CREATE OR REPLACE FUNCTION public.get_proposal_by_token(_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_proposal jsonb;
  v_items jsonb;
  v_org jsonb;
BEGIN
  SELECT to_jsonb(p) INTO v_proposal
  FROM (
    SELECT id, org_id, title, status, cover_note, terms, currency,
           subtotal, tax_rate, total, expires_at, sent_at, viewed_at,
           approved_at, declined_at, approved_by_name, contact_id
    FROM public.proposals WHERE public_token = _token
  ) p;

  IF v_proposal IS NULL THEN RETURN NULL; END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(li) ORDER BY (li.sort_order, li.id)), '[]'::jsonb) INTO v_items
  FROM (
    SELECT id, sort_order, description, quantity, unit_price, subtotal,
           is_optional, client_accepted
    FROM public.proposal_line_items
    WHERE proposal_id = (v_proposal->>'id')::uuid
    ORDER BY sort_order, id
  ) li;

  SELECT to_jsonb(o) INTO v_org
  FROM (
    SELECT id, name, slug, logo_url, brand_color
    FROM public.organizations
    WHERE id = (v_proposal->>'org_id')::uuid
  ) o;

  RETURN jsonb_build_object(
    'proposal', v_proposal,
    'line_items', v_items,
    'org', v_org
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_proposal_by_token(text) TO anon, authenticated;

-- Public mark viewed
CREATE OR REPLACE FUNCTION public.mark_proposal_viewed(_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id uuid; v_status text;
BEGIN
  SELECT id, status INTO v_id, v_status FROM public.proposals WHERE public_token = _token;
  IF v_id IS NULL THEN RETURN; END IF;
  UPDATE public.proposals
    SET viewed_at = COALESCE(viewed_at, now()),
        status = CASE WHEN status = 'sent' THEN 'viewed' ELSE status END,
        updated_at = now()
  WHERE id = v_id;
  INSERT INTO public.proposal_activity(proposal_id, event, actor) VALUES (v_id, 'viewed', 'client');
END;
$$;
GRANT EXECUTE ON FUNCTION public.mark_proposal_viewed(text) TO anon, authenticated;

-- Public toggle optional add-on acceptance
CREATE OR REPLACE FUNCTION public.toggle_proposal_addon(_token text, _line_item_id uuid, _accepted boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_pid uuid;
BEGIN
  SELECT id INTO v_pid FROM public.proposals
    WHERE public_token = _token AND status NOT IN ('approved','declined','expired');
  IF v_pid IS NULL THEN RAISE EXCEPTION 'Proposal not editable'; END IF;

  UPDATE public.proposal_line_items
    SET client_accepted = _accepted
  WHERE id = _line_item_id AND proposal_id = v_pid AND is_optional = true;
END;
$$;
GRANT EXECUTE ON FUNCTION public.toggle_proposal_addon(text, uuid, boolean) TO anon, authenticated;

-- Public submit decision
CREATE OR REPLACE FUNCTION public.submit_proposal_decision(
  _token text,
  _decision text, -- 'approved' | 'declined'
  _name text DEFAULT NULL,
  _reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id uuid;
BEGIN
  IF _decision NOT IN ('approved','declined') THEN
    RAISE EXCEPTION 'Invalid decision';
  END IF;
  SELECT id INTO v_id FROM public.proposals
    WHERE public_token = _token AND status NOT IN ('approved','declined','expired');
  IF v_id IS NULL THEN RAISE EXCEPTION 'Proposal not actionable'; END IF;

  UPDATE public.proposals
    SET status = _decision,
        approved_at = CASE WHEN _decision='approved' THEN now() ELSE approved_at END,
        declined_at = CASE WHEN _decision='declined' THEN now() ELSE declined_at END,
        approved_by_name = CASE WHEN _decision='approved' THEN _name ELSE approved_by_name END,
        decline_reason = CASE WHEN _decision='declined' THEN _reason ELSE decline_reason END,
        updated_at = now()
  WHERE id = v_id;

  INSERT INTO public.proposal_activity(proposal_id, event, actor, meta)
    VALUES (v_id, _decision, 'client', jsonb_build_object('name', _name, 'reason', _reason));
END;
$$;
GRANT EXECUTE ON FUNCTION public.submit_proposal_decision(text, text, text, text) TO anon, authenticated;
