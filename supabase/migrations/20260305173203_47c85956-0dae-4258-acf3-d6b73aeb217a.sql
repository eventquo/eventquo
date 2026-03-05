
CREATE TABLE public.bug_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL DEFAULT 'bug',
  subject text NOT NULL,
  description text NOT NULL,
  screenshot_url text,
  user_email text,
  user_name text,
  org_name text,
  current_page text,
  user_agent text,
  screen_size text,
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  beta_tester_id uuid REFERENCES public.beta_testers(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'new',
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bug_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage bug reports" ON public.bug_reports
  FOR ALL TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

CREATE POLICY "Service role inserts bug reports" ON public.bug_reports
  FOR INSERT TO service_role
  WITH CHECK (true);
