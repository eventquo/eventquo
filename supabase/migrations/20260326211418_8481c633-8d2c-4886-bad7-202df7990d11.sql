ALTER TABLE public.trip_vendors 
  ADD COLUMN IF NOT EXISTS deposit_amount numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS balance_due_date date DEFAULT NULL;