
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Remove any previous schedule with the same name (safe on first run)
DO $$
BEGIN
  PERFORM cron.unschedule('swap-abc-discount-daily');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'swap-abc-discount-daily',
  '17 6 * * *',
  $$
  SELECT net.http_post(
    url := 'https://wbidlizbdvoqneagxddb.supabase.co/functions/v1/swap-abc-discount',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
