CREATE OR REPLACE FUNCTION public.get_batch_top_links(p_batch_id uuid)
 RETURNS TABLE(clicked_url text, click_count bigint, unique_recipients bigint)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT ece.clicked_url, COUNT(*)::bigint, COUNT(DISTINCT e.recipient)::bigint
  FROM public.email_click_events ece
  JOIN public.emails e ON e.id = ece.email_id
  JOIN public.email_batches b ON b.id = e.batch_id
  WHERE e.batch_id = p_batch_id
    AND auth.uid() IS NOT NULL
    AND (public.user_is_admin_of_org(auth.uid(), b.org_id) OR public.is_super_admin())
  GROUP BY ece.clicked_url
  ORDER BY 2 DESC
  LIMIT 50;
$function$;
REVOKE EXECUTE ON FUNCTION public.get_batch_top_links(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_batch_top_links(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_proposal_by_token(_token text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_proposal jsonb; v_items jsonb; v_org jsonb; v_org_id uuid;
BEGIN
  IF _token IS NULL OR length(_token) < 16 THEN RETURN NULL; END IF;
  SELECT org_id INTO v_org_id FROM public.proposals WHERE public_token = _token;
  SELECT to_jsonb(p) INTO v_proposal FROM (
    SELECT id, title, status, cover_note, terms, currency, subtotal, tax_rate, total,
           expires_at, sent_at, viewed_at, approved_at, declined_at, approved_by_name
    FROM public.proposals WHERE public_token = _token) p;
  IF v_proposal IS NULL THEN RETURN NULL; END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(li) ORDER BY (li.sort_order, li.id)), '[]'::jsonb) INTO v_items
  FROM (SELECT id, sort_order, description, quantity, unit_price, subtotal, is_optional, client_accepted
        FROM public.proposal_line_items WHERE proposal_id = (v_proposal->>'id')::uuid) li;
  SELECT to_jsonb(o) INTO v_org FROM (
    SELECT name, slug, logo_url, monogram_url, header_image_url, footer_image_url, brand_color,
           tagline, contact_email, contact_phone, social_website, mailing_address
    FROM public.organizations WHERE id = v_org_id) o;
  RETURN jsonb_build_object('proposal', v_proposal, 'line_items', v_items, 'org', v_org);
END;
$function$;

CREATE OR REPLACE FUNCTION public.rsvp_lookup(_event_id uuid, _email text)
 RETURNS TABLE(id uuid, event_id uuid, name text, email text, category text, status text, notes text, custom_fields jsonb, plus_one_allowed boolean, plus_one_name text, plus_one_id uuid)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT g.id, g.event_id, g.name, g.email, g.category, g.status, g.notes,
         g.custom_fields, g.plus_one_allowed, g.plus_one_name, g.plus_one_id
  FROM public.event_guests g
  WHERE _event_id IS NOT NULL AND _email IS NOT NULL AND length(trim(_email)) >= 3 AND position('@' in _email) > 1
    AND g.event_id = _event_id AND g.email IS NOT NULL AND lower(trim(g.email)) = lower(trim(_email))
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.get_public_open_shifts(_token uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_org record; v_shifts jsonb; v_booked jsonb; v_roster jsonb;
BEGIN
  IF _token IS NULL THEN RETURN NULL; END IF;
  SELECT id, name, logo_url, brand_color INTO v_org FROM public.organizations WHERE staff_share_token = _token;
  IF v_org.id IS NULL THEN RETURN NULL; END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.shift_date NULLS LAST, s.start_time NULLS LAST), '[]'::jsonb) INTO v_shifts
  FROM (SELECT os.id, os.title, os.description, os.shift_date, os.start_time, os.end_time,
           os.hourly_rate, os.slots_available, os.slots_filled, os.status, os.location, t.name AS trip_name
    FROM public.open_shifts os LEFT JOIN public.trips t ON t.id = os.trip_id
    WHERE os.org_id = v_org.id AND os.status = 'open' AND os.slots_filled < os.slots_available
      AND (os.shift_date IS NULL OR os.shift_date >= current_date)) s;
  SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.shift_date NULLS LAST, b.start_time NULLS LAST), '[]'::jsonb) INTO v_booked
  FROM (SELECT ss.id, ss.title, ss.shift_date, ss.start_time, ss.end_time, ss.color, ss.notes, ss.location,
           ss.staff_member_id, sm.name AS staff_name, sm.position AS staff_position, sm.color AS staff_color, t.name AS trip_name
    FROM public.staff_shifts ss
    LEFT JOIN public.staff_members sm ON sm.id = ss.staff_member_id AND sm.org_id = v_org.id
    LEFT JOIN public.trips t ON t.id = ss.trip_id
    WHERE ss.org_id = v_org.id AND (ss.shift_date IS NULL OR ss.shift_date >= current_date)) b;
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.name), '[]'::jsonb) INTO v_roster
  FROM (SELECT id, name, position, color, (email IS NOT NULL AND length(trim(email)) > 0) AS has_email
    FROM public.staff_members WHERE org_id = v_org.id AND COALESCE(is_active, true) = true) r;
  RETURN jsonb_build_object('org', jsonb_build_object('name', v_org.name, 'logo_url', v_org.logo_url, 'brand_color', v_org.brand_color, 'id', v_org.id),
    'shifts', v_shifts, 'booked', v_booked, 'roster', v_roster);
END;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_public_shift_claim(_token uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_claim record; v_shift record; v_staff record; v_org jsonb; v_shift_pub jsonb; v_staff_pub jsonb;
BEGIN
  IF _token IS NULL THEN RETURN jsonb_build_object('status', 'invalid'); END IF;
  SELECT * INTO v_claim FROM public.public_shift_claims WHERE confirmation_token = _token;
  IF v_claim.id IS NULL THEN RETURN jsonb_build_object('status', 'invalid'); END IF;
  SELECT jsonb_build_object('name', name, 'logo_url', logo_url, 'brand_color', brand_color) INTO v_org
    FROM public.organizations WHERE id = v_claim.org_id;
  SELECT * INTO v_shift FROM public.open_shifts WHERE id = v_claim.shift_id AND org_id = v_claim.org_id;
  SELECT * INTO v_staff FROM public.staff_members WHERE id = v_claim.staff_member_id AND org_id = v_claim.org_id;
  v_shift_pub := CASE WHEN v_shift.id IS NULL THEN NULL ELSE jsonb_build_object(
    'id', v_shift.id, 'title', v_shift.title, 'shift_date', v_shift.shift_date, 'start_time', v_shift.start_time,
    'end_time', v_shift.end_time, 'location', v_shift.location) END;
  v_staff_pub := CASE WHEN v_staff.id IS NULL THEN NULL ELSE jsonb_build_object('id', v_staff.id, 'name', v_staff.name) END;
  IF v_claim.confirmed_at IS NOT NULL OR v_claim.status = 'approved' THEN
    RETURN jsonb_build_object('status', 'already_confirmed', 'org', v_org, 'shift', v_shift_pub, 'staff', v_staff_pub);
  END IF;
  IF v_claim.status = 'declined' THEN RETURN jsonb_build_object('status', 'declined', 'org', v_org); END IF;
  IF v_shift.id IS NULL OR v_staff.id IS NULL OR v_shift.slots_filled >= v_shift.slots_available THEN
    RETURN jsonb_build_object('status', 'unavailable', 'org', v_org);
  END IF;
  INSERT INTO public.staff_shifts (org_id, staff_member_id, shift_date, start_time, end_time, title, notes, trip_id, location)
  VALUES (v_shift.org_id, v_staff.id, v_shift.shift_date, v_shift.start_time, v_shift.end_time, v_shift.title, v_claim.notes, v_shift.trip_id, v_shift.location);
  UPDATE public.open_shifts SET slots_filled = slots_filled + 1,
    status = CASE WHEN slots_filled + 1 >= slots_available THEN 'filled' ELSE status END, updated_at = now()
  WHERE id = v_shift.id;
  UPDATE public.public_shift_claims SET status = 'approved', confirmed_at = now(), updated_at = now() WHERE id = v_claim.id;
  RETURN jsonb_build_object('status', 'confirmed', 'org', v_org, 'shift', v_shift_pub, 'staff', v_staff_pub);
END;
$function$;