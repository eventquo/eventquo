-- Add cursor column for tracking last sent-folder pull
ALTER TABLE public.connected_email_accounts
  ADD COLUMN IF NOT EXISTS last_sent_pull_at timestamptz;

-- Ensure pg_cron and pg_net extensions are enabled
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Unschedule existing job if present (idempotent)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'pull-sent-mail-every-2min') THEN
    PERFORM cron.unschedule('pull-sent-mail-every-2min');
  END IF;
END $$;

-- Schedule the sent-mail puller every 2 minutes
SELECT cron.schedule(
  'pull-sent-mail-every-2min',
  '*/2 * * * *',
  $$
  SELECT public.invoke_edge_function('pull-sent-mail', '{}'::jsonb);
  $$
);