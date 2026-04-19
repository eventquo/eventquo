
-- Create a private config table to hold the service-role key for trigger -> edge-function calls
-- This replaces the broken vault.decrypted_secrets reads inside trigger functions.
CREATE TABLE IF NOT EXISTS public.app_config (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;

-- No policies = nobody can SELECT via PostgREST. SECURITY DEFINER functions can still read it.
DROP POLICY IF EXISTS "no_access" ON public.app_config;

-- Helper to invoke an edge function from inside a trigger
CREATE OR REPLACE FUNCTION public.invoke_edge_function(_fn_name text, _payload jsonb)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url text;
  v_key text;
  v_request_id bigint;
BEGIN
  SELECT value INTO v_url FROM public.app_config WHERE key = 'supabase_url';
  SELECT value INTO v_key FROM public.app_config WHERE key = 'service_role_key';

  IF v_url IS NULL OR v_key IS NULL THEN
    RAISE WARNING 'invoke_edge_function: missing app_config (supabase_url/service_role_key)';
    RETURN NULL;
  END IF;

  SELECT net.http_post(
    url := v_url || '/functions/v1/' || _fn_name,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_key
    ),
    body := _payload
  ) INTO v_request_id;

  RETURN v_request_id;
END;
$$;

-- Rewrite notify_new_contact to use the helper
CREATE OR REPLACE FUNCTION public.notify_new_contact()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.org_id IS NULL THEN RETURN NEW; END IF;

  PERFORM public.invoke_edge_function(
    'send-push-notification',
    jsonb_build_object(
      'type', 'new_contact',
      'org_id', NEW.org_id,
      'contact_name', COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, ''),
      'contact_email', NEW.email
    )
  );

  PERFORM public.invoke_edge_function(
    'send-alert-email',
    jsonb_build_object(
      'action_key', 'new_contact',
      'org_id', NEW.org_id,
      'title', 'New Contact: ' || COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, ''),
      'body', COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, '') || COALESCE(' (' || NEW.email || ')', '') || ' was added to your contacts.',
      'url', '/admin/clients'
    )
  );

  RETURN NEW;
END;
$$;

-- Rewrite notify_new_email
CREATE OR REPLACE FUNCTION public.notify_new_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid;
BEGIN
  IF NEW.direction <> 'inbound' THEN RETURN NEW; END IF;

  SELECT org_id INTO v_org_id FROM public.user_roles
    WHERE user_id = NEW.user_id AND role = 'admin' LIMIT 1;

  IF v_org_id IS NULL THEN RETURN NEW; END IF;

  PERFORM public.invoke_edge_function(
    'send-push-notification',
    jsonb_build_object(
      'type', 'new_email',
      'org_id', v_org_id,
      'email_subject', COALESCE(NEW.subject, '(no subject)'),
      'email_sender', NEW.sender
    )
  );

  PERFORM public.invoke_edge_function(
    'send-alert-email',
    jsonb_build_object(
      'action_key', 'new_email',
      'org_id', v_org_id,
      'title', 'New Email from ' || COALESCE(NEW.sender, 'Unknown'),
      'body', 'Subject: ' || COALESCE(NEW.subject, '(no subject)'),
      'url', '/admin/inbox'
    )
  );

  RETURN NEW;
END;
$$;

-- Rewrite notify_payment_received
CREATE OR REPLACE FUNCTION public.notify_payment_received()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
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

  PERFORM public.invoke_edge_function(
    'send-push-notification',
    jsonb_build_object(
      'type', 'payment_received',
      'org_id', v_org_id,
      'client_name', trim(v_client_name),
      'amount', NEW.amount
    )
  );

  PERFORM public.invoke_edge_function(
    'send-alert-email',
    jsonb_build_object(
      'action_key', 'payment_received',
      'org_id', v_org_id,
      'title', 'Payment Received — $' || NEW.amount,
      'body', trim(v_client_name) || ' made a payment of $' || NEW.amount || '.',
      'url', '/admin/payments'
    )
  );

  RETURN NEW;
END;
$$;
