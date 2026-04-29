CREATE OR REPLACE FUNCTION public.trigger_flow_processing_type_changed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  supabase_url text;
  service_key text;
BEGIN
  BEGIN
    SELECT decrypted_secret INTO supabase_url FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1;
    SELECT decrypted_secret INTO service_key FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
  END;

  IF supabase_url IS NOT NULL AND service_key IS NOT NULL THEN
    PERFORM net.http_post(
      url := supabase_url || '/functions/v1/process-flows',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      ),
      body := jsonb_build_object(
        'event', 'type_changed',
        'client_id', NEW.id,
        'org_id', NEW.org_id,
        'new_type', NEW.client_type,
        'old_type', OLD.client_type
      )
    );
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS on_client_type_changed_trigger_flows ON public.clients;

CREATE TRIGGER on_client_type_changed_trigger_flows
  AFTER UPDATE OF client_type ON public.clients
  FOR EACH ROW
  WHEN (old.client_type IS DISTINCT FROM new.client_type)
  EXECUTE FUNCTION public.trigger_flow_processing_type_changed();