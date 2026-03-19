
-- Add forward_phone to org_twilio_connections
ALTER TABLE public.org_twilio_connections
  ADD COLUMN IF NOT EXISTS forward_phone text,
  ADD COLUMN IF NOT EXISTS voicemail_greeting text DEFAULT 'Please leave a message after the beep.';

-- Create voicemails table
CREATE TABLE public.voicemails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  from_number text NOT NULL,
  to_number text,
  recording_url text,
  recording_duration integer,
  twilio_call_sid text,
  twilio_recording_sid text,
  is_read boolean NOT NULL DEFAULT false,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.voicemails ENABLE ROW LEVEL SECURITY;

-- Admin can see their org voicemails
CREATE POLICY "Admins can view own org voicemails"
  ON public.voicemails FOR SELECT TO authenticated
  USING (org_id = public.get_user_org_id());

CREATE POLICY "Admins can update own org voicemails"
  ON public.voicemails FOR UPDATE TO authenticated
  USING (org_id = public.get_user_org_id());

-- Add direction column to call_log if not exists
ALTER TABLE public.call_log
  ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'outbound';

-- Create storage bucket for voicemails
INSERT INTO storage.buckets (id, name, public) VALUES ('voicemails', 'voicemails', false)
ON CONFLICT (id) DO NOTHING;
