
-- Beta settings (singleton config table)
CREATE TABLE public.beta_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  max_testers integer NOT NULL DEFAULT 25,
  beta_duration_months integer NOT NULL DEFAULT 6,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.beta_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage beta settings"
  ON public.beta_settings FOR ALL
  TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

CREATE POLICY "Anyone can read beta settings"
  ON public.beta_settings FOR SELECT
  TO anon, authenticated
  USING (true);

-- Insert default config
INSERT INTO public.beta_settings (max_testers, beta_duration_months) VALUES (25, 6);

-- Beta testers table
CREATE TABLE public.beta_testers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  company_name text,
  status text NOT NULL DEFAULT 'active',
  beta_starts_at timestamptz NOT NULL DEFAULT now(),
  beta_ends_at timestamptz NOT NULL DEFAULT (now() + interval '6 months'),
  chosen_post_beta_plan text DEFAULT 'package_one',
  bug_count integer NOT NULL DEFAULT 0,
  last_bug_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.beta_testers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage beta testers"
  ON public.beta_testers FOR ALL
  TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

CREATE POLICY "Users view own beta record"
  ON public.beta_testers FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());
