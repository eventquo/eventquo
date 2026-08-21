
-- Queue EventQuo invoices/payments for Xero when a connection exists.
CREATE OR REPLACE FUNCTION public.enqueue_xero_payment_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _org_id uuid;
  _mode text;
BEGIN
  SELECT c.org_id INTO _org_id FROM public.clients c WHERE c.id = NEW.client_id;
  IF _org_id IS NULL THEN RETURN NEW; END IF;

  SELECT x.sync_mode INTO _mode
  FROM public.org_xero_connections x
  WHERE x.org_id = _org_id AND x.status = 'connected' AND x.tenant_id IS NOT NULL;

  IF _mode IS NULL OR _mode = 'manual' THEN RETURN NEW; END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.amount IS NOT DISTINCT FROM OLD.amount THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.xero_pending_syncs (org_id, entity_type, entity_id, action, summary, amount, status)
  VALUES (
    _org_id,
    CASE WHEN NEW.status = 'paid' THEN 'payment' ELSE 'invoice' END,
    NEW.id,
    'upsert',
    COALESCE(NEW.package_type, 'Invoice') || ' — ' || COALESCE(NEW.status::text, ''),
    NEW.amount,
    CASE WHEN _mode = 'auto' THEN 'approved' ELSE 'pending' END
  )
  ON CONFLICT (org_id, entity_type, entity_id, status) DO UPDATE
    SET amount = EXCLUDED.amount, summary = EXCLUDED.summary, updated_at = now();

  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.enqueue_xero_payment_sync() FROM anon, authenticated;

DROP TRIGGER IF EXISTS trg_enqueue_xero_payment_sync ON public.payments;
CREATE TRIGGER trg_enqueue_xero_payment_sync
AFTER INSERT OR UPDATE ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.enqueue_xero_payment_sync();

-- Lock down the status helper added earlier
REVOKE EXECUTE ON FUNCTION public.get_xero_connection_status(uuid) FROM anon, public;

-- Process approved Xero queue items every 10 minutes
DO $$ BEGIN PERFORM cron.unschedule('xero-process-queue'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule(
  'xero-process-queue',
  '*/10 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://wbidlizbdvoqneagxddb.supabase.co/functions/v1/xero-process-queue',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
