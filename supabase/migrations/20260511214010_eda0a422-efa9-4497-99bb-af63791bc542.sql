ALTER TABLE public.event_guests ADD COLUMN IF NOT EXISTS max_party_size INT;

CREATE OR REPLACE FUNCTION public.rsvp_update(_guest_id uuid, _email text, _updates jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_guest_email text;
  v_max int;
  v_members jsonb;
  v_size int;
BEGIN
  SELECT lower(email), max_party_size INTO v_guest_email, v_max FROM public.event_guests WHERE id = _guest_id;
  IF v_guest_email IS NULL OR v_guest_email <> lower(_email) THEN
    RAISE EXCEPTION 'Unauthorized: email does not match guest record';
  END IF;

  v_members := COALESCE(_updates->'party_members', NULL);
  IF v_members IS NOT NULL AND v_max IS NOT NULL THEN
    -- Clamp members to max - 1 (since primary counts as 1)
    IF jsonb_array_length(v_members) > GREATEST(v_max - 1, 0) THEN
      v_members := (SELECT jsonb_agg(elem) FROM (
        SELECT elem FROM jsonb_array_elements(v_members) WITH ORDINALITY AS t(elem, idx)
        WHERE idx <= GREATEST(v_max - 1, 0)
      ) s);
    END IF;
  END IF;

  IF v_members IS NOT NULL THEN
    v_size := 1 + COALESCE(jsonb_array_length(v_members), 0);
  ELSE
    v_size := NULL;
  END IF;

  UPDATE public.event_guests
  SET
    status = COALESCE((_updates->>'status')::text, status),
    name = COALESCE((_updates->>'name')::text, name),
    custom_fields = COALESCE((_updates->'custom_fields')::jsonb, custom_fields),
    plus_one_name = CASE WHEN _updates ? 'plus_one_name' THEN (_updates->>'plus_one_name')::text ELSE plus_one_name END,
    plus_one_id = CASE WHEN _updates ? 'plus_one_id' THEN (_updates->>'plus_one_id')::uuid ELSE plus_one_id END,
    party_members = CASE WHEN v_members IS NOT NULL THEN v_members ELSE party_members END,
    party_size = COALESCE(v_size, party_size),
    updated_at = now()
  WHERE id = _guest_id;
END;
$function$;