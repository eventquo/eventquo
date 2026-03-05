
-- Tags table: org-level tags with optional grouping
CREATE TABLE public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  group_name text DEFAULT NULL,
  color text DEFAULT '#6b7280',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(org_id, name)
);

-- Junction: contact tags
CREATE TABLE public.contact_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(client_id, tag_id)
);

-- Junction: vendor tags
CREATE TABLE public.vendor_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(vendor_id, tag_id)
);

-- RLS
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_tags ENABLE ROW LEVEL SECURITY;

-- Tags: admins manage their org tags
CREATE POLICY "Admins manage org tags" ON public.tags
FOR ALL TO authenticated
USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Contact tags: admins manage via org
CREATE POLICY "Admins manage org contact tags" ON public.contact_tags
FOR ALL TO authenticated
USING (
  (is_admin() AND EXISTS (
    SELECT 1 FROM clients c WHERE c.id = contact_tags.client_id AND c.org_id = get_user_org_id()
  )) OR is_super_admin()
)
WITH CHECK (
  (is_admin() AND EXISTS (
    SELECT 1 FROM clients c WHERE c.id = contact_tags.client_id AND c.org_id = get_user_org_id()
  )) OR is_super_admin()
);

-- Vendor tags: admins manage via org
CREATE POLICY "Admins manage org vendor tags" ON public.vendor_tags
FOR ALL TO authenticated
USING (
  (is_admin() AND EXISTS (
    SELECT 1 FROM vendors v WHERE v.id = vendor_tags.vendor_id AND v.org_id = get_user_org_id()
  )) OR is_super_admin()
)
WITH CHECK (
  (is_admin() AND EXISTS (
    SELECT 1 FROM vendors v WHERE v.id = vendor_tags.vendor_id AND v.org_id = get_user_org_id()
  )) OR is_super_admin()
);

-- Updated_at trigger for tags
CREATE TRIGGER update_tags_updated_at
  BEFORE UPDATE ON public.tags
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
