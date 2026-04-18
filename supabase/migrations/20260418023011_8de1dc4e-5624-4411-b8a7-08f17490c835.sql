ALTER TABLE public.flow_step_runs
ADD COLUMN IF NOT EXISTS error_message text;