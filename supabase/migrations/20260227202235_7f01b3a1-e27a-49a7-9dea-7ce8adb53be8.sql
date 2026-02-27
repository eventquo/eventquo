
-- Table for org-specific invoice line items (packages & add-ons)
CREATE TABLE public.invoice_line_items (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  label text NOT NULL,
  item_type text NOT NULL DEFAULT 'package' CHECK (item_type IN ('package', 'addon')),
  price numeric NOT NULL DEFAULT 0,
  has_quantity boolean NOT NULL DEFAULT false,
  unit_label text DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.invoice_line_items ENABLE ROW LEVEL SECURITY;

-- Admins manage their own org's line items
CREATE POLICY "Admins manage org invoice line items"
  ON public.invoice_line_items
  FOR ALL
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Auto-set org_id on insert
CREATE TRIGGER set_invoice_line_items_org_id
  BEFORE INSERT ON public.invoice_line_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_org_id();

-- Auto-update updated_at
CREATE TRIGGER update_invoice_line_items_updated_at
  BEFORE UPDATE ON public.invoice_line_items
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
