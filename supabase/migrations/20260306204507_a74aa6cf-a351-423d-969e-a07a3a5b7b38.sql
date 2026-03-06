CREATE TABLE public.onboarding_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  dismissed_at timestamp with time zone DEFAULT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(org_id)
);

ALTER TABLE public.onboarding_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own org onboarding"
  ON public.onboarding_progress
  FOR ALL
  TO authenticated
  USING ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin())
  WITH CHECK ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin());