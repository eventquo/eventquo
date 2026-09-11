CREATE OR REPLACE FUNCTION public.notify_new_support_ticket()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.invoke_edge_function(
    'support-ticket-alert',
    jsonb_build_object('ticket_id', NEW.id)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_new_support_ticket ON public.support_tickets;
CREATE TRIGGER trg_notify_new_support_ticket
AFTER INSERT ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.notify_new_support_ticket();

SELECT cron.unschedule('support-unresolved-daily')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'support-unresolved-daily');

SELECT cron.schedule(
  'support-unresolved-daily',
  '0 13 * * *',
  $$SELECT public.invoke_edge_function('support-ticket-alert', '{"digest": true}'::jsonb);$$
);