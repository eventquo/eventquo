
-- 1. Create form_sources table
CREATE TABLE public.form_sources (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  source_value text,
  match_sender text,
  auto_tag_ids uuid[] NOT NULL DEFAULT '{}',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (org_id, name)
);

CREATE INDEX idx_form_sources_org ON public.form_sources(org_id);

ALTER TABLE public.form_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins view form sources" ON public.form_sources
  FOR SELECT USING (org_id = get_user_org_id() OR is_super_admin());
CREATE POLICY "Org admins insert form sources" ON public.form_sources
  FOR INSERT WITH CHECK (org_id = get_user_org_id());
CREATE POLICY "Org admins update form sources" ON public.form_sources
  FOR UPDATE USING (org_id = get_user_org_id());
CREATE POLICY "Org admins delete form sources" ON public.form_sources
  FOR DELETE USING (org_id = get_user_org_id());

CREATE TRIGGER update_form_sources_updated_at
  BEFORE UPDATE ON public.form_sources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Backfill: create a default form_source for every org that currently has mappings or an inbound id
INSERT INTO public.form_sources (org_id, name, source_value, is_default)
SELECT DISTINCT o.id, 'Default', 'external_form', true
FROM public.organizations o
WHERE o.org_inbound_id IS NOT NULL
ON CONFLICT (org_id, name) DO NOTHING;

-- 3. Add form_source_id to field_mappings
ALTER TABLE public.field_mappings
  ADD COLUMN form_source_id uuid REFERENCES public.form_sources(id) ON DELETE CASCADE;

-- Backfill existing field_mappings to each org's default source
UPDATE public.field_mappings fm
SET form_source_id = fs.id
FROM public.form_sources fs
WHERE fs.org_id = fm.org_id AND fs.is_default = true AND fm.form_source_id IS NULL;

-- Drop old uniqueness, add new one scoped to source
ALTER TABLE public.field_mappings
  DROP CONSTRAINT IF EXISTS field_mappings_org_id_external_label_key;

ALTER TABLE public.field_mappings
  ALTER COLUMN form_source_id SET NOT NULL;

ALTER TABLE public.field_mappings
  ADD CONSTRAINT field_mappings_source_label_key UNIQUE (form_source_id, external_label);

CREATE INDEX idx_field_mappings_source ON public.field_mappings(form_source_id);

-- 4. Add form_source_id to pending_form_samples
ALTER TABLE public.pending_form_samples
  ADD COLUMN form_source_id uuid REFERENCES public.form_sources(id) ON DELETE SET NULL;

CREATE INDEX idx_pending_form_samples_source ON public.pending_form_samples(form_source_id);
