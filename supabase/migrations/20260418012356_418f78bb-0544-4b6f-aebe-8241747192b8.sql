CREATE TABLE IF NOT EXISTS public.hidden_stripe_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  stripe_invoice_id text NOT NULL,
  stripe_customer_id text,
  hidden_by uuid NOT NULL,
  hidden_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, stripe_invoice_id)
);

ALTER TABLE public.hidden_stripe_invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view hidden invoices for their org"
ON public.hidden_stripe_invoices FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.org_id = hidden_stripe_invoices.org_id
      AND ur.role IN ('admin', 'super_admin')
  )
);

CREATE POLICY "Admins can hide invoices for their org"
ON public.hidden_stripe_invoices FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.org_id = hidden_stripe_invoices.org_id
      AND ur.role IN ('admin', 'super_admin')
  )
);

CREATE POLICY "Admins can unhide invoices for their org"
ON public.hidden_stripe_invoices FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.org_id = hidden_stripe_invoices.org_id
      AND ur.role IN ('admin', 'super_admin')
  )
);

CREATE INDEX IF NOT EXISTS idx_hidden_stripe_invoices_org ON public.hidden_stripe_invoices(org_id);