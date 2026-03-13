ALTER TABLE public.flow_steps
  ADD COLUMN schedule_type text NOT NULL DEFAULT 'delay',
  ADD COLUMN scheduled_date timestamp with time zone;