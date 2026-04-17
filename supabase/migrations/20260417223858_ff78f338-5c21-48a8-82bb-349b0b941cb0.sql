-- 1. Add unique inbound ID to organizations
ALTER TABLE public.organizations
ADD COLUMN IF NOT EXISTS org_inbound_id TEXT UNIQUE;

-- Generate inbound IDs for existing orgs
CREATE OR REPLACE FUNCTION public.generate_inbound_id()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  new_id TEXT;
  exists_check BOOLEAN;
BEGIN
  LOOP
    -- 6-char lowercase alphanumeric
    new_id := lower(substring(md5(random()::text || clock_timestamp()::text) from 1 for 6));
    SELECT EXISTS(SELECT 1 FROM public.organizations WHERE org_inbound_id = new_id) INTO exists_check;
    EXIT WHEN NOT exists_check;
  END LOOP;
  RETURN new_id;
END;
$$;

-- Backfill existing orgs
UPDATE public.organizations
SET org_inbound_id = public.generate_inbound_id()
WHERE org_inbound_id IS NULL;

-- Auto-generate on insert
CREATE OR REPLACE FUNCTION public.set_org_inbound_id()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.org_inbound_id IS NULL THEN
    NEW.org_inbound_id := public.generate_inbound_id();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_org_inbound_id ON public.organizations;
CREATE TRIGGER trg_set_org_inbound_id
BEFORE INSERT ON public.organizations
FOR EACH ROW
EXECUTE FUNCTION public.set_org_inbound_id();

-- 2. Field mappings table
CREATE TABLE IF NOT EXISTS public.field_mappings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  external_label TEXT NOT NULL,
  eventquo_field TEXT NOT NULL CHECK (eventquo_field IN (
    'first_name', 'last_name', 'email', 'phone',
    'event_date', 'event_type', 'notes', 'company_name', 'location'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, external_label)
);

ALTER TABLE public.field_mappings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins can view their field mappings"
ON public.field_mappings FOR SELECT
USING (org_id = public.get_user_org_id() OR public.is_super_admin());

CREATE POLICY "Org admins can insert field mappings"
ON public.field_mappings FOR INSERT
WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Org admins can update field mappings"
ON public.field_mappings FOR UPDATE
USING (org_id = public.get_user_org_id());

CREATE POLICY "Org admins can delete field mappings"
ON public.field_mappings FOR DELETE
USING (org_id = public.get_user_org_id());

CREATE TRIGGER update_field_mappings_updated_at
BEFORE UPDATE ON public.field_mappings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Add source column to form_submissions
ALTER TABLE public.form_submissions
ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'internal'
CHECK (source IN ('internal', 'external'));

ALTER TABLE public.form_submissions
ADD COLUMN IF NOT EXISTS external_source_email TEXT;

-- 4. RPC for the inbound webhook to look up an org by inbound ID (used by edge function with service role, but we add SECURITY DEFINER for safety)
CREATE OR REPLACE FUNCTION public.get_org_by_inbound_id(_inbound_id TEXT)
RETURNS UUID
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.organizations WHERE org_inbound_id = _inbound_id LIMIT 1;
$$;