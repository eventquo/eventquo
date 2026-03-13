ALTER TABLE public.emails ADD COLUMN IF NOT EXISTS send_status text NOT NULL DEFAULT 'sent';
COMMENT ON COLUMN public.emails.send_status IS 'Delivery status: sent, delivered, failed';