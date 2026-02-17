
-- Step 1: Convert column to text temporarily
ALTER TABLE public.trips 
  ALTER COLUMN status DROP DEFAULT,
  ALTER COLUMN status TYPE text;

-- Step 2: Map old values to new
UPDATE public.trips SET status = 'draft' WHERE status IN ('inquiry', 'planning');
UPDATE public.trips SET status = 'published' WHERE status IN ('booked', 'confirmed');
UPDATE public.trips SET status = 'editing' WHERE status = 'in_progress';
UPDATE public.trips SET status = 'complete' WHERE status IN ('completed', 'cancelled');

-- Step 3: Drop old enum and create new
DROP TYPE public.trip_status;
CREATE TYPE public.trip_status AS ENUM ('draft', 'published', 'editing', 'complete');

-- Step 4: Convert column back to enum
ALTER TABLE public.trips 
  ALTER COLUMN status TYPE public.trip_status USING status::public.trip_status,
  ALTER COLUMN status SET DEFAULT 'draft'::public.trip_status;
