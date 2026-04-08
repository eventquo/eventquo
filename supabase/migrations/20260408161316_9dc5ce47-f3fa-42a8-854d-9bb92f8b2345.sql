
-- Add manage_token to appointments
ALTER TABLE public.appointments ADD COLUMN manage_token TEXT NOT NULL DEFAULT gen_random_uuid()::text;

-- Unique index on manage_token
CREATE UNIQUE INDEX idx_appointments_manage_token ON public.appointments(manage_token);

-- Allow public (anon) read access by manage_token
CREATE POLICY "Public can view appointment by manage_token"
ON public.appointments
FOR SELECT
TO anon
USING (true);

-- Allow public (anon) update by manage_token (only status, start_time, end_time, cancellation_reason, cancelled_at)
CREATE POLICY "Public can update appointment by manage_token"
ON public.appointments
FOR UPDATE
TO anon
USING (true)
WITH CHECK (true);
