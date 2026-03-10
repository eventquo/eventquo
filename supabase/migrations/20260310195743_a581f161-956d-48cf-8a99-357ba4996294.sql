
CREATE TABLE public.vendor_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  icon text NOT NULL DEFAULT 'package',
  color text NOT NULL DEFAULT '#6b7280',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vendor_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org vendor categories"
  ON public.vendor_categories FOR ALL
  TO authenticated
  USING ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin())
  WITH CHECK ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin());

CREATE TRIGGER update_vendor_categories_updated_at
  BEFORE UPDATE ON public.vendor_categories
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER set_vendor_categories_org_id
  BEFORE INSERT ON public.vendor_categories
  FOR EACH ROW EXECUTE FUNCTION set_org_id();
