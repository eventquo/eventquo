
-- Store org-level fee configuration
CREATE TABLE public.org_fees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE UNIQUE,
  tax_rate numeric NOT NULL DEFAULT 0,
  management_fee_rate numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.org_fees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own org fees"
ON public.org_fees FOR ALL
USING (
  (is_admin() AND org_id = get_user_org_id()) OR is_super_admin()
);

CREATE TRIGGER update_org_fees_updated_at
BEFORE UPDATE ON public.org_fees
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
