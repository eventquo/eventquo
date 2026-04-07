
-- Add tax_label to org_fees for international tax naming (e.g. GST, VAT, HST, IVA)
ALTER TABLE public.org_fees ADD COLUMN IF NOT EXISTS tax_label text NOT NULL DEFAULT 'Tax';

-- Add schedule_type to payment_terms: 'fixed' (existing behavior) or 'monthly' (deposit + monthly installments)
ALTER TABLE public.payment_terms ADD COLUMN IF NOT EXISTS schedule_type text NOT NULL DEFAULT 'fixed';
