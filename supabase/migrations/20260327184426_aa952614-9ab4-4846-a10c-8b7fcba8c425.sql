
-- Rental Inventory: product catalog with full warehouse tracking
CREATE TABLE public.rental_inventory (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  description TEXT,
  daily_rate NUMERIC(10,2) NOT NULL DEFAULT 0,
  hourly_rate NUMERIC(10,2),
  quantity_owned INTEGER NOT NULL DEFAULT 0,
  condition TEXT NOT NULL DEFAULT 'good',
  storage_location TEXT,
  image_url TEXT,
  sku TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rental Orders
CREATE TABLE public.rental_orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  order_number TEXT NOT NULL,
  trip_id UUID REFERENCES public.trips(id) ON DELETE SET NULL,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  delivery_date TIMESTAMPTZ,
  pickup_date TIMESTAMPTZ,
  delivery_address TEXT,
  delivery_notes TEXT,
  subtotal NUMERIC(10,2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  total NUMERIC(10,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rental Order Line Items
CREATE TABLE public.rental_order_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID REFERENCES public.rental_orders(id) ON DELETE CASCADE NOT NULL,
  inventory_item_id UUID REFERENCES public.rental_inventory(id) ON DELETE RESTRICT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  rate NUMERIC(10,2) NOT NULL DEFAULT 0,
  rate_type TEXT NOT NULL DEFAULT 'daily',
  subtotal NUMERIC(10,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rental Agreements (reuses agreement pattern)
CREATE TABLE public.rental_agreements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  order_id UUID REFERENCES public.rental_orders(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  signature_data TEXT,
  signature_method TEXT,
  signed_at TIMESTAMPTZ,
  signed_by_name TEXT,
  signer_ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rental Payments
CREATE TABLE public.rental_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  order_id UUID REFERENCES public.rental_orders(id) ON DELETE CASCADE NOT NULL,
  amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  method TEXT NOT NULL DEFAULT 'other',
  status TEXT NOT NULL DEFAULT 'pending',
  paid_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rental Staff Assignments
CREATE TABLE public.rental_staff_assignments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  order_id UUID REFERENCES public.rental_orders(id) ON DELETE CASCADE NOT NULL,
  user_id UUID NOT NULL,
  role TEXT NOT NULL DEFAULT 'setup',
  scheduled_start TIMESTAMPTZ,
  scheduled_end TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Rental Maintenance Log
CREATE TABLE public.rental_maintenance_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  inventory_item_id UUID REFERENCES public.rental_inventory(id) ON DELETE CASCADE NOT NULL,
  log_type TEXT NOT NULL DEFAULT 'inspection',
  description TEXT,
  cost NUMERIC(10,2),
  performed_by TEXT,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Add rentals to org_modules
INSERT INTO public.org_modules (org_id, module_key, enabled)
SELECT id, 'rentals', false FROM public.organizations
ON CONFLICT (org_id, module_key) DO NOTHING;

-- Enable RLS on all tables
ALTER TABLE public.rental_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_agreements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_staff_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_maintenance_log ENABLE ROW LEVEL SECURITY;

-- RLS Policies: rental_inventory
CREATE POLICY "Admins manage own org inventory" ON public.rental_inventory
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- RLS Policies: rental_orders
CREATE POLICY "Admins manage own org orders" ON public.rental_orders
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- RLS Policies: rental_order_items
CREATE POLICY "Admins manage order items via order" ON public.rental_order_items
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.rental_orders ro WHERE ro.id = order_id AND ro.org_id = public.get_user_org_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.rental_orders ro WHERE ro.id = order_id AND ro.org_id = public.get_user_org_id()));

-- RLS Policies: rental_agreements
CREATE POLICY "Admins manage own org rental agreements" ON public.rental_agreements
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- RLS Policies: rental_payments
CREATE POLICY "Admins manage own org rental payments" ON public.rental_payments
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- RLS Policies: rental_staff_assignments
CREATE POLICY "Admins manage own org rental staff" ON public.rental_staff_assignments
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- RLS Policies: rental_maintenance_log
CREATE POLICY "Admins manage own org maintenance logs" ON public.rental_maintenance_log
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Auto-set org_id triggers
CREATE TRIGGER set_rental_inventory_org_id BEFORE INSERT ON public.rental_inventory
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();
CREATE TRIGGER set_rental_orders_org_id BEFORE INSERT ON public.rental_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();
CREATE TRIGGER set_rental_agreements_org_id BEFORE INSERT ON public.rental_agreements
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();
CREATE TRIGGER set_rental_payments_org_id BEFORE INSERT ON public.rental_payments
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();
CREATE TRIGGER set_rental_staff_org_id BEFORE INSERT ON public.rental_staff_assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();
CREATE TRIGGER set_rental_maintenance_org_id BEFORE INSERT ON public.rental_maintenance_log
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

-- Updated_at triggers
CREATE TRIGGER update_rental_inventory_updated_at BEFORE UPDATE ON public.rental_inventory
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_rental_orders_updated_at BEFORE UPDATE ON public.rental_orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_rental_agreements_updated_at BEFORE UPDATE ON public.rental_agreements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
