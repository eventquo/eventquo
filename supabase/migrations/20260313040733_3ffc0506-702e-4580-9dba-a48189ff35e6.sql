-- Create tag_groups table
CREATE TABLE public.tag_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#6b7280',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(org_id, name)
);

-- RLS
ALTER TABLE public.tag_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org tag groups"
  ON public.tag_groups FOR ALL
  TO authenticated
  USING ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin())
  WITH CHECK ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin());

-- Auto-set org_id trigger
CREATE TRIGGER set_tag_groups_org_id
  BEFORE INSERT ON public.tag_groups
  FOR EACH ROW EXECUTE FUNCTION set_org_id();

CREATE TRIGGER update_tag_groups_updated_at
  BEFORE UPDATE ON public.tag_groups
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Add group_id FK to tags
ALTER TABLE public.tags ADD COLUMN group_id uuid REFERENCES public.tag_groups(id) ON DELETE SET NULL;