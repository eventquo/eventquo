ALTER TABLE public.org_persona
  ADD COLUMN IF NOT EXISTS extra_preset_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];

CREATE OR REPLACE FUNCTION public.validate_org_persona_extras()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.extra_preset_ids IS NULL THEN
    NEW.extra_preset_ids := '{}'::uuid[];
  END IF;
  IF array_length(NEW.extra_preset_ids, 1) > 2 THEN
    RAISE EXCEPTION 'At most 2 additional brands allowed';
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
$$;

DROP TRIGGER IF EXISTS org_persona_validate_extras ON public.org_persona;
CREATE TRIGGER org_persona_validate_extras
  BEFORE INSERT OR UPDATE ON public.org_persona
  FOR EACH ROW EXECUTE FUNCTION public.validate_org_persona_extras();