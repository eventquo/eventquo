-- Add support for multiple forwarding phone numbers (simultaneous ring)
ALTER TABLE public.org_twilio_connections
ADD COLUMN IF NOT EXISTS forward_phones jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Migrate existing single forward_phone into the new array
UPDATE public.org_twilio_connections
SET forward_phones = jsonb_build_array(jsonb_build_object('number', forward_phone, 'label', 'Primary'))
WHERE forward_phone IS NOT NULL
  AND forward_phone <> ''
  AND (forward_phones IS NULL OR forward_phones = '[]'::jsonb);