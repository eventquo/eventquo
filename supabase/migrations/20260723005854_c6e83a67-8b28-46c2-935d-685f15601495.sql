
ALTER TABLE public.open_shifts ADD COLUMN IF NOT EXISTS location text;
ALTER TABLE public.staff_shifts ADD COLUMN IF NOT EXISTS location text;

CREATE OR REPLACE FUNCTION public.get_public_open_shifts(_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org record;
  v_shifts jsonb;
  v_booked jsonb;
BEGIN
  SELECT id, name, logo_url, brand_color INTO v_org
  FROM public.organizations WHERE staff_share_token = _token;
  IF v_org.id IS NULL THEN RETURN NULL; END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.shift_date NULLS LAST, s.start_time NULLS LAST), '[]'::jsonb)
  INTO v_shifts
  FROM (
    SELECT os.id, os.title, os.description, os.shift_date, os.start_time, os.end_time,
           os.hourly_rate, os.slots_available, os.slots_filled, os.status, os.location,
           t.name AS trip_name
    FROM public.open_shifts os
    LEFT JOIN public.trips t ON t.id = os.trip_id
    WHERE os.org_id = v_org.id
      AND os.status = 'open'
      AND os.slots_filled < os.slots_available
      AND (os.shift_date IS NULL OR os.shift_date >= current_date)
  ) s;

  SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.shift_date NULLS LAST, b.start_time NULLS LAST), '[]'::jsonb)
  INTO v_booked
  FROM (
    SELECT ss.id, ss.title, ss.shift_date, ss.start_time, ss.end_time,
           ss.color, ss.notes, ss.location,
           ss.staff_member_id,
           sm.name AS staff_name, sm.position AS staff_position, sm.color AS staff_color,
           t.name AS trip_name
    FROM public.staff_shifts ss
    LEFT JOIN public.staff_members sm ON sm.id = ss.staff_member_id
    LEFT JOIN public.trips t ON t.id = ss.trip_id
    WHERE ss.org_id = v_org.id
      AND (ss.shift_date IS NULL OR ss.shift_date >= current_date)
  ) b;

  RETURN jsonb_build_object(
    'org', to_jsonb(v_org),
    'shifts', v_shifts,
    'booked', v_booked
  );
END;
$function$;
