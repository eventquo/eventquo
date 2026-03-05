
-- Super admin tags (global, not org-scoped)
CREATE TABLE public.sa_tags (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#6b7280',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID NOT NULL
);

ALTER TABLE public.sa_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage sa_tags"
  ON public.sa_tags FOR ALL
  TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

-- Junction: sa_tags <-> organizations (planners)
CREATE TABLE public.sa_planner_tags (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.sa_tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, tag_id)
);

ALTER TABLE public.sa_planner_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage sa_planner_tags"
  ON public.sa_planner_tags FOR ALL
  TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

-- Junction: sa_tags <-> profiles (profile-type leads)
CREATE TABLE public.sa_lead_tags (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  profile_id UUID NOT NULL,
  tag_id UUID NOT NULL REFERENCES public.sa_tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (profile_id, tag_id)
);

ALTER TABLE public.sa_lead_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage sa_lead_tags"
  ON public.sa_lead_tags FOR ALL
  TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

-- Junction: sa_tags <-> clients (client-type leads)
CREATE TABLE public.sa_client_tags (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.sa_tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (client_id, tag_id)
);

ALTER TABLE public.sa_client_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage sa_client_tags"
  ON public.sa_client_tags FOR ALL
  TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());
