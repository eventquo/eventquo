
-- Create vendor_contacts junction table
CREATE TABLE public.vendor_contacts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  vendor_id UUID NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  org_id UUID REFERENCES public.organizations(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(vendor_id, client_id)
);

-- Enable RLS
ALTER TABLE public.vendor_contacts ENABLE ROW LEVEL SECURITY;

-- Auto-set org_id from vendor
CREATE OR REPLACE FUNCTION public.set_vendor_contact_org_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  SELECT org_id INTO NEW.org_id FROM public.vendors WHERE id = NEW.vendor_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_set_vendor_contact_org_id
BEFORE INSERT ON public.vendor_contacts
FOR EACH ROW
EXECUTE FUNCTION public.set_vendor_contact_org_id();

-- RLS policies
CREATE POLICY "Admins can view vendor contacts in their org"
ON public.vendor_contacts FOR SELECT
TO authenticated
USING (org_id = public.get_user_org_id());

CREATE POLICY "Admins can insert vendor contacts in their org"
ON public.vendor_contacts FOR INSERT
TO authenticated
WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete vendor contacts in their org"
ON public.vendor_contacts FOR DELETE
TO authenticated
USING (org_id = public.get_user_org_id() AND public.is_admin());

CREATE POLICY "Admins can update vendor contacts in their org"
ON public.vendor_contacts FOR UPDATE
TO authenticated
USING (org_id = public.get_user_org_id() AND public.is_admin());

-- Index for fast lookups
CREATE INDEX idx_vendor_contacts_vendor_id ON public.vendor_contacts(vendor_id);
CREATE INDEX idx_vendor_contacts_client_id ON public.vendor_contacts(client_id);
CREATE INDEX idx_vendor_contacts_org_id ON public.vendor_contacts(org_id);
