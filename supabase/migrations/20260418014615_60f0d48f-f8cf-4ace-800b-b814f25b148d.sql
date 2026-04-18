-- Recipients table for resumable batch sends
CREATE TABLE IF NOT EXISTS public.email_batch_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.email_batches(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | sent | failed | skipped
  error TEXT,
  email_id UUID REFERENCES public.emails(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ebr_batch_status ON public.email_batch_recipients(batch_id, status);
CREATE INDEX IF NOT EXISTS idx_ebr_org ON public.email_batch_recipients(org_id);

ALTER TABLE public.email_batch_recipients ENABLE ROW LEVEL SECURITY;

-- Org-scoped read/manage for admins, staff, super_admins
CREATE POLICY "org members can view batch recipients"
  ON public.email_batch_recipients
  FOR SELECT
  USING (
    org_id = public.get_user_org_id()
    OR org_id = public.get_staff_org_id()
    OR public.is_super_admin()
  );

CREATE POLICY "admins can insert batch recipients"
  ON public.email_batch_recipients
  FOR INSERT
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "admins can update batch recipients"
  ON public.email_batch_recipients
  FOR UPDATE
  USING (org_id = public.get_user_org_id());

CREATE POLICY "admins can delete batch recipients"
  ON public.email_batch_recipients
  FOR DELETE
  USING (org_id = public.get_user_org_id());