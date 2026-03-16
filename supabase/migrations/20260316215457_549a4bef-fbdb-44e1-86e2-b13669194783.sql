
-- Add new trigger event values for payments and form submissions
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'payment_created';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'payment_paid';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'form_submitted';
