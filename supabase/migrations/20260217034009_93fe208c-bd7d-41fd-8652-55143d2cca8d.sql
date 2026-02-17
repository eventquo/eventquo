
-- Create client type enum
CREATE TYPE public.client_type AS ENUM ('lead', 'booked', 'current', 'past');

-- Add client_type column with default 'lead'
ALTER TABLE public.clients ADD COLUMN client_type public.client_type NOT NULL DEFAULT 'lead';
