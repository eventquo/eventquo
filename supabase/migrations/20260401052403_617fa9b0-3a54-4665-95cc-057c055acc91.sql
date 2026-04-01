
CREATE OR REPLACE FUNCTION public.notify_new_contact()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  supabase_url text;
  service_key text;
BEGIN
  IF NEW.org_id IS NULL THEN RETURN NEW; END IF;

  BEGIN
    SELECT decrypted_secret INTO supabase_url FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1;
    SELECT decrypted_secret INTO service_key FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
  END;

  IF supabase_url IS NOT NULL AND service_key IS NOT NULL THEN
    -- Existing push notification
    PERFORM net.http_post(
      url := supabase_url || '/functions/v1/send-push-notification',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      ),
      body := jsonb_build_object(
        'type', 'new_contact',
        'org_id', NEW.org_id,
        'contact_name', COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, ''),
        'contact_email', NEW.email
      )
    );

    -- Alert email
    PERFORM net.http_post(
      url := supabase_url || '/functions/v1/send-alert-email',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      ),
      body := jsonb_build_object(
        'action_key', 'new_contact',
        'org_id', NEW.org_id,
        'title', 'New Contact: ' || COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, ''),
        'body', COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, '') || COALESCE(' (' || NEW.email || ')', '') || ' was added to your contacts.',
        'url', '/admin/clients'
      )
    );
  END IF;

  RETURN NEW;
END;
$function$;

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
  IF NEW.status <> 'paid' OR (OLD.status IS NOT DISTINCT FROM NEW.status) THEN
    RETURN NEW;
  END IF;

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
    -- Existing push notification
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

    -- Alert email
    PERFORM net.http_post(
      url := supabase_url || '/functions/v1/send-alert-email',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      ),
      body := jsonb_build_object(
        'action_key', 'payment_received',
        'org_id', v_org_id,
        'title', 'Payment Received — $' || NEW.amount,
        'body', trim(v_client_name) || ' made a payment of $' || NEW.amount || '.',
        'url', '/admin/payments'
      )
    );
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_new_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  supabase_url text;
  service_key text;
  v_org_id uuid;
BEGIN
  IF NEW.direction <> 'inbound' THEN RETURN NEW; END IF;

  SELECT org_id INTO v_org_id FROM public.user_roles
    WHERE user_id = NEW.user_id AND role = 'admin' LIMIT 1;

  IF v_org_id IS NULL THEN RETURN NEW; END IF;

  BEGIN
    SELECT decrypted_secret INTO supabase_url FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL' LIMIT 1;
    SELECT decrypted_secret INTO service_key FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
  END;

  IF supabase_url IS NOT NULL AND service_key IS NOT NULL THEN
    -- Existing push notification
    PERFORM net.http_post(
      url := supabase_url || '/functions/v1/send-push-notification',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      ),
      body := jsonb_build_object(
        'type', 'new_email',
        'org_id', v_org_id,
        'email_subject', COALESCE(NEW.subject, '(no subject)'),
        'email_sender', NEW.sender
      )
    );

    -- Alert email
    PERFORM net.http_post(
      url := supabase_url || '/functions/v1/send-alert-email',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      ),
      body := jsonb_build_object(
        'action_key', 'new_email',
        'org_id', v_org_id,
        'title', 'New Email from ' || COALESCE(NEW.sender, 'Unknown'),
        'body', 'Subject: ' || COALESCE(NEW.subject, '(no subject)'),
        'url', '/admin/inbox'
      )
    );
  END IF;

  RETURN NEW;
END;
$function$;
