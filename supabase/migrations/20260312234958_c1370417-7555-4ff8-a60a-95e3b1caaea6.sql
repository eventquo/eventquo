
-- Add signers array (JSON), tax_rate snapshot, and payment method fields to booking_links
ALTER TABLE public.booking_links
  ADD COLUMN IF NOT EXISTS signers jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tax_rate numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_method text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS etransfer_date date DEFAULT NULL;

-- Add custom_lines to invoice_items stored on booking_links (already uses invoice_items jsonb, we'll store custom lines there)
