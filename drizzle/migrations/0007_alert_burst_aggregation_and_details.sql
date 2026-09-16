-- lovable-cron-fallback-reviewed: 288 runs/day; parked burst alerts have no row-change trigger to fire them, a 5-minute backstop bounds grouped-alert delay
alter table public.pending_alert_digests
  add column if not exists mode text not null default 'daily',
  add column if not exists meta jsonb;

create index if not exists pending_alert_digests_mode_idx on public.pending_alert_digests (mode, created_at);

create or replace function public.notify_new_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
DECLARE
  v_org_id uuid;
  v_sender text := lower(coalesce(NEW.sender, ''));
  v_recent int;
  v_preview text;
BEGIN
  IF NEW.direction <> 'inbound' THEN RETURN NEW; END IF;

  IF v_sender ~ '^(notifications|noreply|no-reply|alerts|notify|mailer-daemon|postmaster)@'
     OR v_sender LIKE '%@notify.eventquo.com'
     OR coalesce(NEW.subject, '') LIKE '🔔%' THEN
    RETURN NEW;
  END IF;

  SELECT org_id INTO v_org_id FROM public.user_roles
    WHERE user_id = NEW.user_id AND role = 'admin' LIMIT 1;

  IF v_org_id IS NULL THEN RETURN NEW; END IF;

  SELECT count(*) INTO v_recent
  FROM public.emails
  WHERE user_id = NEW.user_id
    AND direction = 'inbound'
    AND created_at > now() - interval '10 minutes'
    AND id <> NEW.id;
  IF v_recent > 5 THEN RETURN NEW; END IF;

  v_preview := left(btrim(regexp_replace(regexp_replace(coalesce(NEW.body, ''), '<[^>]*>', ' ', 'g'), '\s+', ' ', 'g')), 220);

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
      'url', '/admin/inbox',
      'meta', jsonb_build_object(
        'channel', 'email',
        'from', COALESCE(NEW.sender, 'Unknown'),
        'subject', COALESCE(NEW.subject, '(no subject)'),
        'preview', v_preview
      )
    )
  );

  RETURN NEW;
END;
$$;

select cron.schedule(
  'flush-alert-bursts',
  '*/5 * * * *',
  $$select public.invoke_edge_function('flush-alert-bursts', '{}'::jsonb);$$
);