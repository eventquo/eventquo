CREATE OR REPLACE FUNCTION public.prevent_system_list_delete()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.list_type = 'system'
     AND EXISTS (SELECT 1 FROM public.organizations WHERE id = OLD.org_id) THEN
    RAISE EXCEPTION 'Cannot delete system lists';
  END IF;
  RETURN OLD;
END;
$function$;