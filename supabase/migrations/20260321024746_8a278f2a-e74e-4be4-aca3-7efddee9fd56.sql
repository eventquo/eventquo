ALTER TABLE public.org_twilio_connections
  ADD COLUMN IF NOT EXISTS api_key_sid text,
  ADD COLUMN IF NOT EXISTS api_key_secret text,
  ADD COLUMN IF NOT EXISTS twiml_app_sid text;