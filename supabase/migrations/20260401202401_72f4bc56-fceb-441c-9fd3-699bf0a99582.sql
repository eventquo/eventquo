-- Drop the overly broad policy
DROP POLICY IF EXISTS "Public can view org branding" ON public.organizations;

-- Replace with a scoped policy: only orgs that have active forms
CREATE POLICY "Public can view org branding for active forms"
ON public.organizations
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.forms f
    WHERE f.org_id = organizations.id AND f.is_active = true
  )
);