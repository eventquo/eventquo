ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS white_glove_enabled boolean NOT NULL DEFAULT false;

CREATE TABLE public.white_glove_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  submitted_by uuid,
  source_system text NOT NULL DEFAULT 'spreadsheet',
  data_types text[] NOT NULL DEFAULT '{}',
  notes text,
  wants_us_to_export boolean NOT NULL DEFAULT false,
  files jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'new',
  import_summary jsonb,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.white_glove_requests TO authenticated;
GRANT ALL ON public.white_glove_requests TO service_role;
ALTER TABLE public.white_glove_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org admins view own requests" ON public.white_glove_requests FOR SELECT TO authenticated
  USING (public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin());
CREATE POLICY "Org admins create requests" ON public.white_glove_requests FOR INSERT TO authenticated
  WITH CHECK (public.user_is_admin_of_org(auth.uid(), org_id));
CREATE POLICY "Super admins manage requests" ON public.white_glove_requests FOR UPDATE TO authenticated
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
CREATE POLICY "Super admins delete requests" ON public.white_glove_requests FOR DELETE TO authenticated
  USING (public.is_super_admin());
CREATE TRIGGER trg_wg_updated BEFORE UPDATE ON public.white_glove_requests FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "WG org admins upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'white-glove' AND public.user_is_admin_of_org(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "WG read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'white-glove' AND (public.is_super_admin() OR public.user_is_admin_of_org(auth.uid(), ((storage.foldername(name))[1])::uuid)));