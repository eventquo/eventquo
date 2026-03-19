ALTER TABLE public.sms_log 
ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'outbound',
ADD COLUMN IF NOT EXISTS is_read boolean NOT NULL DEFAULT false;