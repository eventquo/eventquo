CREATE TABLE public.pending_form_samples (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  raw_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  sender text,
  subject text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  detected_at timestamptz,
  CONSTRAINT pending_form_samples_status_check CHECK (status IN ('pending', 'captured', 'mapped', 'discarded'))
);

CREATE INDEX idx_pending_form_samples_org_status ON public.pending_form_samples(org_id, status, created_at DESC);

ALTER TABLE public.pending_form_samples ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins can view their pending samples"
  ON public.pending_form_samples FOR SELECT
  USING (org_id = public.get_user_org_id() OR public.is_super_admin());

CREATE POLICY "Org admins can update their pending samples"
  ON public.pending_form_samples FOR UPDATE
  USING (org_id = public.get_user_org_id());

CREATE POLICY "Org admins can insert pending samples"
  ON public.pending_form_samples FOR INSERT
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Org admins can delete their pending samples"
  ON public.pending_form_samples FOR DELETE
  USING (org_id = public.get_user_org_id());