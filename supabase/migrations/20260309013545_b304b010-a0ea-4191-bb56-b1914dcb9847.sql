-- Create client_types table for customizable lead/contact statuses
CREATE TABLE public.client_types (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#6b7280',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(org_id, key)
);

-- Enable RLS
ALTER TABLE public.client_types ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Admins manage their org's client types
CREATE POLICY "Admins manage org client types" ON public.client_types
FOR ALL TO authenticated
USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Add trigger for updated_at
CREATE TRIGGER update_client_types_updated_at
  BEFORE UPDATE ON public.client_types
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Add trigger to auto-set org_id
CREATE TRIGGER set_client_types_org_id
  BEFORE INSERT ON public.client_types
  FOR EACH ROW EXECUTE FUNCTION set_org_id();