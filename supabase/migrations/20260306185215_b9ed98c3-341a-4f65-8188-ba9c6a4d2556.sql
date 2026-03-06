-- Drop the overly permissive public read policy
DROP POLICY IF EXISTS "Anyone can read widget configs" ON public.widget_configs;

-- Add a scoped read policy: only admins of the org or super admins
CREATE POLICY "Org admins read own widget config"
ON public.widget_configs
FOR SELECT
USING (
  (is_admin() AND org_id = get_user_org_id())
  OR is_super_admin()
);