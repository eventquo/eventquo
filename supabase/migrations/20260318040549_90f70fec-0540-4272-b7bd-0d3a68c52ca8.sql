
CREATE OR REPLACE FUNCTION public.notify_payment_received()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  supabase_url text;
  service_key text;
  v_org_id uuid;
  v_client_name text;
BEGIN
  -- Only fire when status changes to 'paid'
  IF NEW.status <> 'paid' OR (OLD.status IS NOT DISTINCT FROM NEW.status) THEN
    RETURN NEW;
  END IF;

  -- Get org_id from the payment's client
  SELECT c.org_id, COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')
    INTO v_org_id, v_client_name
    FROM public.clients c
    WHERE c.id = NEW.client_id
    LIMIT 1;

  IF v_org_id IS NULL THEN RETURN NEW; END IF;

  BEGIN
    SELECT decrypted_secret INTO supabase_url FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1;
    SELECT decrypted_secret INTO service_key FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
  END;

  IF supabase_url IS NOT NULL AND service_key IS NOT NULL THEN
    PERFORM net.http_post(
      url := supabase_url || '/functions/v1/send-push-notification',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      ),
      body := jsonb_build_object(
        'type', 'payment_received',
        'org_id', v_org_id,
        'client_name', trim(v_client_name),
        'amount', NEW.amount
      )
    );
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER on_payment_status_paid
  AFTER UPDATE ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_payment_received();
