-- Allow clients to view their organization (for branding/logo)
CREATE POLICY "Clients view own org"
  ON public.organizations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.clients c
      WHERE c.org_id = organizations.id
        AND c.user_id = auth.uid()
    )
  );