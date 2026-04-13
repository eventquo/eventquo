
-- ============================================================
-- 1. BUG REPORTS: Remove public PII exposure
-- ============================================================
DROP POLICY IF EXISTS "Anyone can view known issues" ON public.bug_reports;

-- Create a safe function that returns only non-PII columns
CREATE OR REPLACE FUNCTION public.get_public_known_issues()
RETURNS TABLE (
  id uuid,
  admin_title text,
  admin_description text,
  estimated_fix_date timestamp with time zone,
  status text,
  report_count integer,
  subject text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, admin_title, admin_description, estimated_fix_date, status, report_count, subject
  FROM public.bug_reports
  WHERE is_known_issue = true AND parent_bug_id IS NULL
  ORDER BY report_count DESC;
$$;

-- ============================================================
-- 2. PUSH VAPID KEYS: Enable RLS (deny all direct access)
-- ============================================================
ALTER TABLE public.push_vapid_keys ENABLE ROW LEVEL SECURITY;
-- No user-facing policies needed; edge functions use service_role which bypasses RLS

-- ============================================================
-- 3. ITINERARY LABELS: Fix broken self-referential policy
-- ============================================================
DROP POLICY IF EXISTS "Users can manage their org itinerary labels" ON public.itinerary_labels;

CREATE POLICY "Users can manage their org itinerary labels"
  ON public.itinerary_labels
  FOR ALL
  TO authenticated
  USING (org_id IN (SELECT ur.org_id FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'))
  WITH CHECK (org_id IN (SELECT ur.org_id FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin'));

-- ============================================================
-- 4. ORGANIZATIONS: Replace over-exposing branding policy
-- ============================================================
DROP POLICY IF EXISTS "Public can view org branding for active forms" ON public.organizations;

-- Create a safe branding function that returns only needed columns
CREATE OR REPLACE FUNCTION public.get_org_branding(_org_id uuid)
RETURNS TABLE (
  id uuid,
  name text,
  slug text,
  logo_url text,
  brand_color text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.id, o.name, o.slug, o.logo_url, o.brand_color
  FROM public.organizations o
  WHERE o.id = _org_id;
$$;

-- ============================================================
-- 5. WEDDING SITES STORAGE: Add ownership checks
-- ============================================================
DROP POLICY IF EXISTS "Authenticated users can delete own wedding images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update own wedding images" ON storage.objects;

CREATE POLICY "Authenticated users can delete own wedding images"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'wedding-sites'
  AND (storage.foldername(name))[1] = (auth.uid())::text
);

CREATE POLICY "Authenticated users can update own wedding images"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'wedding-sites'
  AND (storage.foldername(name))[1] = (auth.uid())::text
);

-- ============================================================
-- 6. EVENT GUESTS: Replace blanket true policies with scoped RPC
-- ============================================================
DROP POLICY IF EXISTS "Public RSVP read own" ON public.event_guests;
DROP POLICY IF EXISTS "Public RSVP update own" ON public.event_guests;

-- Create a secure RPC for public RSVP lookup by email
CREATE OR REPLACE FUNCTION public.rsvp_lookup(_event_id uuid, _email text)
RETURNS TABLE (
  id uuid,
  event_id uuid,
  name text,
  email text,
  category text,
  status text,
  notes text,
  custom_fields jsonb,
  plus_one_allowed boolean,
  plus_one_name text,
  plus_one_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.id, g.event_id, g.name, g.email, g.category, g.status, g.notes,
         g.custom_fields, g.plus_one_allowed, g.plus_one_name, g.plus_one_id
  FROM public.event_guests g
  WHERE g.event_id = _event_id AND lower(g.email) = lower(_email)
  LIMIT 1;
$$;

-- Create a secure RPC for public RSVP update
CREATE OR REPLACE FUNCTION public.rsvp_update(
  _guest_id uuid,
  _email text,
  _updates jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_guest_email text;
BEGIN
  -- Verify the email matches the guest record
  SELECT lower(email) INTO v_guest_email FROM public.event_guests WHERE id = _guest_id;
  IF v_guest_email IS NULL OR v_guest_email <> lower(_email) THEN
    RAISE EXCEPTION 'Unauthorized: email does not match guest record';
  END IF;

  UPDATE public.event_guests
  SET
    status = COALESCE((_updates->>'status')::text, status),
    name = COALESCE((_updates->>'name')::text, name),
    custom_fields = COALESCE((_updates->'custom_fields')::jsonb, custom_fields),
    plus_one_name = (_updates->>'plus_one_name')::text,
    plus_one_id = CASE WHEN _updates ? 'plus_one_id' THEN (_updates->>'plus_one_id')::uuid ELSE plus_one_id END,
    updated_at = now()
  WHERE id = _guest_id;
END;
$$;

-- Create a secure RPC for public RSVP plus-one insert
CREATE OR REPLACE FUNCTION public.rsvp_add_plus_one(
  _event_id uuid,
  _parent_guest_id uuid,
  _email text,
  _plus_one_name text,
  _category text DEFAULT 'general'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_guest_email text;
  v_org_id uuid;
  v_new_id uuid;
BEGIN
  -- Verify the email matches the parent guest record
  SELECT lower(email), org_id INTO v_guest_email, v_org_id
  FROM public.event_guests WHERE id = _parent_guest_id AND event_id = _event_id;
  IF v_guest_email IS NULL OR v_guest_email <> lower(_email) THEN
    RAISE EXCEPTION 'Unauthorized: email does not match guest record';
  END IF;

  INSERT INTO public.event_guests (event_id, name, category, status, invited_by_id, org_id)
  VALUES (_event_id, _plus_one_name, _category, 'confirmed', _parent_guest_id, v_org_id)
  RETURNING id INTO v_new_id;

  -- Update parent guest with plus_one_id and plus_one_name
  UPDATE public.event_guests SET plus_one_id = v_new_id, plus_one_name = _plus_one_name, updated_at = now()
  WHERE id = _parent_guest_id;

  RETURN v_new_id;
END;
$$;

-- Create a secure RPC for removing a plus-one
CREATE OR REPLACE FUNCTION public.rsvp_remove_plus_one(
  _parent_guest_id uuid,
  _email text,
  _plus_one_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_guest_email text;
BEGIN
  SELECT lower(email) INTO v_guest_email FROM public.event_guests WHERE id = _parent_guest_id;
  IF v_guest_email IS NULL OR v_guest_email <> lower(_email) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  DELETE FROM public.event_guests WHERE id = _plus_one_id AND invited_by_id = _parent_guest_id;
  UPDATE public.event_guests SET plus_one_id = NULL, plus_one_name = NULL, updated_at = now()
  WHERE id = _parent_guest_id;
END;
$$;
