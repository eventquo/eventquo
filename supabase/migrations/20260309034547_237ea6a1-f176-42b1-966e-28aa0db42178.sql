
-- Drop existing triggers
DROP TRIGGER IF EXISTS on_client_created_trigger_flows ON public.clients;
DROP TRIGGER IF EXISTS on_client_type_changed_trigger_flows ON public.clients;
DROP TRIGGER IF EXISTS on_contact_tag_added_trigger_flows ON public.contact_tags;

-- Recreate function with hardcoded URL approach using current_setting
CREATE OR REPLACE FUNCTION public.trigger_flow_processing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  supabase_url text;
  service_key text;
BEGIN
  -- Use vault for secrets
  BEGIN
    SELECT decrypted_secret INTO supabase_url FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1;
    SELECT decrypted_secret INTO service_key FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    -- Vault access failed, skip
    RETURN NEW;
  END;

  IF supabase_url IS NOT NULL AND service_key IS NOT NULL THEN
    PERFORM net.http_post(
      url := supabase_url || '/functions/v1/process-flows',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      ),
      body := '{}'::jsonb
    );
  END IF;

  RETURN NEW;
END;
$$;

-- Recreate triggers
CREATE TRIGGER on_client_created_trigger_flows
AFTER INSERT ON public.clients
FOR EACH ROW
EXECUTE FUNCTION public.trigger_flow_processing();

CREATE TRIGGER on_client_type_changed_trigger_flows
AFTER UPDATE OF client_type ON public.clients
FOR EACH ROW
WHEN (OLD.client_type IS DISTINCT FROM NEW.client_type)
EXECUTE FUNCTION public.trigger_flow_processing();

CREATE TRIGGER on_contact_tag_added_trigger_flows
AFTER INSERT ON public.contact_tags
FOR EACH ROW
EXECUTE FUNCTION public.trigger_flow_processing();
