CREATE OR REPLACE FUNCTION public.notify_new_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid;
  v_sender text := lower(coalesce(NEW.sender, ''));
  v_recent int;
BEGIN
  IF NEW.direction <> 'inbound' THEN RETURN NEW; END IF;

  -- Never alert on our own outbound system mail (prevents alert -> inbox -> alert loops)
  IF v_sender ~ '^(notifications|noreply|no-reply|alerts|notify|mailer-daemon|postmaster)@'
     OR v_sender LIKE '%@notify.eventquo.com'
     OR coalesce(NEW.subject, '') LIKE '🔔%' THEN
    RETURN NEW;
  END IF;

  SELECT org_id INTO v_org_id FROM public.user_roles
    WHERE user_id = NEW.user_id AND role = 'admin' LIMIT 1;

  IF v_org_id IS NULL THEN RETURN NEW; END IF;

  -- Throttle: at most 5 new-email alerts per mailbox per 10 minutes
  SELECT count(*) INTO v_recent
  FROM public.emails
  WHERE user_id = NEW.user_id
    AND direction = 'inbound'
    AND created_at > now() - interval '10 minutes'
    AND id <> NEW.id;
  IF v_recent > 5 THEN RETURN NEW; END IF;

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