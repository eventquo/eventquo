SELECT cron.schedule(
  'sync-inbox-every-5min',
  '*/5 * * * *',
  $$SELECT public.invoke_edge_function('sync-inbox-incremental', '{"all_accounts": true}'::jsonb);$$
);