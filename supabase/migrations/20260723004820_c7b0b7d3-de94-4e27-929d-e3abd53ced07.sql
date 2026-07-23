
-- Public share token for staff open shifts board
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS staff_share_token uuid UNIQUE DEFAULT gen_random_uuid();

UPDATE public.organizations SET staff_share_token = gen_random_uuid() WHERE staff_share_token IS NULL;

-- Anonymous / non-user shift claims
CREATE TABLE IF NOT EXISTS public.public_shift_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id uuid NOT NULL REFERENCES public.open_shifts(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text,
  phone text,
  notes text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_shift_claims TO authenticated;
GRANT ALL ON public.public_shift_claims TO service_role;

ALTER TABLE public.public_shift_claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage public shift claims in their org"
  ON public.public_shift_claims FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE TRIGGER trg_public_shift_claims_updated_at
  BEFORE UPDATE ON public.public_shift_claims
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_public_shift_claims_shift ON public.public_shift_claims(shift_id);
CREATE INDEX IF NOT EXISTS idx_public_shift_claims_org ON public.public_shift_claims(org_id);

-- Public RPC: fetch org + open shifts by share token
CREATE OR REPLACE FUNCTION public.get_public_open_shifts(_token uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_org record;
  v_shifts jsonb;
BEGIN
  SELECT id, name, logo_url, brand_color INTO v_org
  FROM public.organizations WHERE staff_share_token = _token;
  IF v_org.id IS NULL THEN RETURN NULL; END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.shift_date NULLS LAST, s.start_time NULLS LAST), '[]'::jsonb)
  INTO v_shifts
  FROM (
    SELECT os.id, os.title, os.description, os.shift_date, os.start_time, os.end_time,
           os.hourly_rate, os.slots_available, os.slots_filled, os.status,
           t.name AS trip_name
    FROM public.open_shifts os
    LEFT JOIN public.trips t ON t.id = os.trip_id
    WHERE os.org_id = v_org.id
      AND os.status = 'open'
      AND os.slots_filled < os.slots_available
      AND (os.shift_date IS NULL OR os.shift_date >= current_date)
  ) s;

  RETURN jsonb_build_object(
    'org', to_jsonb(v_org),
    'shifts', v_shifts
  );
END;
$$;

-- Public RPC: submit a claim
CREATE OR REPLACE FUNCTION public.submit_public_shift_claim(
  _token uuid, _shift_id uuid, _name text, _email text, _phone text, _notes text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_org_id uuid; v_shift record; v_id uuid;
BEGIN
  IF _name IS NULL OR length(trim(_name)) = 0 THEN
    RAISE EXCEPTION 'Name is required';
  END IF;
  SELECT id INTO v_org_id FROM public.organizations WHERE staff_share_token = _token;
  IF v_org_id IS NULL THEN RAISE EXCEPTION 'Invalid share link'; END IF;

  SELECT * INTO v_shift FROM public.open_shifts
    WHERE id = _shift_id AND org_id = v_org_id AND status = 'open';
  IF v_shift.id IS NULL THEN RAISE EXCEPTION 'Shift not available'; END IF;
  IF v_shift.slots_filled >= v_shift.slots_available THEN
    RAISE EXCEPTION 'Shift is already full';
  END IF;

  INSERT INTO public.public_shift_claims (shift_id, org_id, name, email, phone, notes)
    VALUES (_shift_id, v_org_id, trim(_name), NULLIF(trim(_email), ''), NULLIF(trim(_phone), ''), NULLIF(trim(_notes), ''))
    RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_open_shifts(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_public_shift_claim(uuid, uuid, text, text, text, text) TO anon, authenticated;
