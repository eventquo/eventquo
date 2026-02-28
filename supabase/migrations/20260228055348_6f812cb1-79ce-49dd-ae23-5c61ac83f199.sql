
-- 1. Add slug to organizations
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS slug text UNIQUE;

-- Generate slugs for existing orgs (lowercase, replace spaces with hyphens)
UPDATE public.organizations 
SET slug = lower(regexp_replace(name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || left(id::text, 4)
WHERE slug IS NULL;

ALTER TABLE public.organizations ALTER COLUMN slug SET NOT NULL;
ALTER TABLE public.organizations ALTER COLUMN slug SET DEFAULT '';

-- 2. Add has_portal_access to clients
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS has_portal_access boolean NOT NULL DEFAULT false;

-- 3. Add has_portal_access to vendors  
ALTER TABLE public.vendors ADD COLUMN IF NOT EXISTS has_portal_access boolean NOT NULL DEFAULT false;

-- 4. Create admin_invites table
CREATE TABLE public.admin_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  invited_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(org_id, email)
);

ALTER TABLE public.admin_invites ENABLE ROW LEVEL SECURITY;

-- Admins can manage their org's invites
CREATE POLICY "Admins manage org invites"
ON public.admin_invites
FOR ALL
USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());
