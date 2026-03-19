
-- Add forward_enabled column to org_twilio_connections
ALTER TABLE public.org_twilio_connections
  ADD COLUMN IF NOT EXISTS forward_enabled boolean NOT NULL DEFAULT false;

-- Add call_missed to flow_trigger_event enum
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'call_missed';

-- Add auto_sms to flow_action_type enum
ALTER TYPE public.flow_action_type ADD VALUE IF NOT EXISTS 'auto_sms';
