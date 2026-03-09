
ALTER TYPE public.flow_step_run_status ADD VALUE IF NOT EXISTS 'skipped';
ALTER TYPE public.flow_step_run_status ADD VALUE IF NOT EXISTS 'failed';
