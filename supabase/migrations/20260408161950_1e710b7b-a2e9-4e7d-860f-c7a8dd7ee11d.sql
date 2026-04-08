ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'appointment_booked';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'appointment_updated';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'appointment_cancelled';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'appointment_days_before';