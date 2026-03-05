
CREATE TABLE public.saved_filters (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  section TEXT NOT NULL, -- 'contacts', 'events', 'vendors'
  filters JSONB NOT NULL DEFAULT '{}',
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.saved_filters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org saved filters"
  ON public.saved_filters
  FOR ALL
  TO authenticated
  USING ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin())
  WITH CHECK ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin());
