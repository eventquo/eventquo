
-- PDF target enum
DO $$ BEGIN
  CREATE TYPE public.pdf_target AS ENUM ('itinerary_admin', 'itinerary_client', 'itinerary_vendor', 'budget_report');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.pdf_target_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  target public.pdf_target NOT NULL,
  design_kind text NOT NULL CHECK (design_kind IN ('itinerary', 'budget')),
  design_id uuid NOT NULL,
  published_by uuid,
  published_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, target)
);

CREATE INDEX IF NOT EXISTS idx_pdf_target_publications_org ON public.pdf_target_publications(org_id);
CREATE INDEX IF NOT EXISTS idx_pdf_target_publications_design ON public.pdf_target_publications(design_id);

ALTER TABLE public.pdf_target_publications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view publications"
  ON public.pdf_target_publications FOR SELECT
  USING (org_id = public.get_user_org_id() OR public.is_super_admin());

CREATE POLICY "Org admins can insert publications"
  ON public.pdf_target_publications FOR INSERT
  WITH CHECK ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "Org admins can update publications"
  ON public.pdf_target_publications FOR UPDATE
  USING ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "Org admins can delete publications"
  ON public.pdf_target_publications FOR DELETE
  USING ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin());

CREATE TRIGGER trg_pdf_target_publications_updated
  BEFORE UPDATE ON public.pdf_target_publications
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Backfill from existing is_default designs
INSERT INTO public.pdf_target_publications (org_id, target, design_kind, design_id, published_by)
SELECT d.org_id, t.target, 'itinerary', d.id, d.created_by
FROM public.itinerary_designs d
CROSS JOIN (VALUES ('itinerary_admin'::public.pdf_target), ('itinerary_client'::public.pdf_target), ('itinerary_vendor'::public.pdf_target)) AS t(target)
WHERE d.is_default = true AND d.org_id IS NOT NULL
ON CONFLICT (org_id, target) DO NOTHING;

INSERT INTO public.pdf_target_publications (org_id, target, design_kind, design_id, published_by)
SELECT d.org_id, 'budget_report'::public.pdf_target, 'budget', d.id, d.created_by
FROM public.budget_report_designs d
WHERE d.is_default = true AND d.org_id IS NOT NULL
ON CONFLICT (org_id, target) DO NOTHING;
