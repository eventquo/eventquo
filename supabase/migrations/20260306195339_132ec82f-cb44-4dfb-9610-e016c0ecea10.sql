
-- Add new booking-related statuses to trip_status enum
ALTER TYPE public.trip_status ADD VALUE IF NOT EXISTS 'inquiry';
ALTER TYPE public.trip_status ADD VALUE IF NOT EXISTS 'booking';
ALTER TYPE public.trip_status ADD VALUE IF NOT EXISTS 'booked';
ALTER TYPE public.trip_status ADD VALUE IF NOT EXISTS 'cancelled';
ALTER TYPE public.trip_status ADD VALUE IF NOT EXISTS 'lost';
