
CREATE TABLE public.form_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_name text NOT NULL,
  form_data jsonb DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'success',
  error_message text,
  page_url text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.form_attempts ENABLE ROW LEVEL SECURITY;

-- Anyone can insert (public forms, anon users)
CREATE POLICY "Anyone can log form attempts"
  ON public.form_attempts FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Only super admins can read
CREATE POLICY "Super admins view form attempts"
  ON public.form_attempts FOR SELECT
  TO authenticated
  USING (is_super_admin());

-- Service role full access
CREATE POLICY "Service role manages form attempts"
  ON public.form_attempts FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
