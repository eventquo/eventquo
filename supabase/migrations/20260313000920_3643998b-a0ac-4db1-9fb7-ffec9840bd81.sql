
-- Table to track bulk email sends
CREATE TABLE public.email_batches (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  subject text NOT NULL DEFAULT '',
  total_count integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'sending',
  created_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone
);

ALTER TABLE public.email_batches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org email batches" ON public.email_batches
  FOR ALL TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Add batch_id to emails so we can compute opens/clicks/bounces
ALTER TABLE public.emails ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.email_batches(id) ON DELETE SET NULL;
