CREATE OR REPLACE FUNCTION public.validate_org_persona_extras()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.extra_preset_ids IS NULL THEN
    NEW.extra_preset_ids := '{}'::uuid[];
  END IF;
  IF NEW.preset_id IS NOT NULL AND NEW.preset_id = ANY(NEW.extra_preset_ids) THEN
    RAISE EXCEPTION 'Additional brands cannot duplicate the primary QuoMode';
  END IF;
  IF NEW.extra_preset_ids IS NOT NULL AND array_length(NEW.extra_preset_ids,1) IS NOT NULL THEN
    IF (SELECT count(DISTINCT x) FROM unnest(NEW.extra_preset_ids) AS x) <> array_length(NEW.extra_preset_ids,1) THEN
      RAISE EXCEPTION 'Duplicate brand ids not allowed';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;