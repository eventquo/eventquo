
-- Junction table for multiple vendors per block event
CREATE TABLE public.block_event_vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  block_event_id UUID NOT NULL REFERENCES public.block_events(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(block_event_id, vendor_id)
);

-- Enable RLS
ALTER TABLE public.block_event_vendors ENABLE ROW LEVEL SECURITY;

-- Admin policy
CREATE POLICY "Admins can manage block_event_vendors" ON public.block_event_vendors
  FOR ALL TO authenticated
  USING (public.is_admin() OR public.is_super_admin())
  WITH CHECK (public.is_admin() OR public.is_super_admin());

-- Vendor read policy
CREATE POLICY "Vendors can read own block_event_vendors" ON public.block_event_vendors
  FOR SELECT TO authenticated
  USING (vendor_id IN (SELECT public.get_vendor_ids_for_user()));

-- Staff read policy
CREATE POLICY "Staff can read block_event_vendors" ON public.block_event_vendors
  FOR SELECT TO authenticated
  USING (public.is_staff());

-- Migrate existing vendor_id data
INSERT INTO public.block_event_vendors (block_event_id, vendor_id)
SELECT id, vendor_id FROM public.block_events WHERE vendor_id IS NOT NULL
ON CONFLICT DO NOTHING;
