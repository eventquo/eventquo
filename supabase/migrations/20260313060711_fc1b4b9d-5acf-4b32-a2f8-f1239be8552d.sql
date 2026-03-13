
-- Add extras column to trip_vendors
ALTER TABLE public.trip_vendors ADD COLUMN IF NOT EXISTS extras numeric DEFAULT 0;

-- Create trip_vendor_payments table
CREATE TABLE public.trip_vendor_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_vendor_id uuid REFERENCES public.trip_vendors(id) ON DELETE CASCADE NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  paid_at date NOT NULL DEFAULT CURRENT_DATE,
  note text,
  receipt_url text,
  receipt_filename text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.trip_vendor_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage trip vendor payments"
  ON public.trip_vendor_payments FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trip_vendors tv
      JOIN public.trips t ON t.id = tv.trip_id
      WHERE tv.id = trip_vendor_payments.trip_vendor_id
      AND t.org_id = public.get_user_org_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trip_vendors tv
      JOIN public.trips t ON t.id = tv.trip_id
      WHERE tv.id = trip_vendor_payments.trip_vendor_id
      AND t.org_id = public.get_user_org_id()
    )
  );
