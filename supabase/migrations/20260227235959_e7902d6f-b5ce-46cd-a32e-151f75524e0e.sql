
-- Forms table
CREATE TABLE public.forms (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid REFERENCES public.organizations(id),
  name text NOT NULL,
  description text,
  fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  submit_button_text text NOT NULL DEFAULT 'Submit',
  success_message text NOT NULL DEFAULT 'Thank you! We''ll be in touch soon.',
  brand_color text DEFAULT '#c9a96e',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org forms"
  ON public.forms FOR ALL
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Form submissions table
CREATE TABLE public.form_submissions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  form_id uuid NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  client_id uuid REFERENCES public.clients(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.form_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org form submissions"
  ON public.form_submissions FOR ALL
  USING ((is_admin() AND (EXISTS (
    SELECT 1 FROM public.forms f WHERE f.id = form_submissions.form_id AND f.org_id = get_user_org_id()
  ))) OR is_super_admin());

-- Public insert policy for form submissions (no auth required)
CREATE POLICY "Anyone can submit forms"
  ON public.form_submissions FOR INSERT
  WITH CHECK (true);

-- Auto-set org_id trigger for forms
CREATE TRIGGER set_forms_org_id
  BEFORE INSERT ON public.forms
  FOR EACH ROW
  EXECUTE FUNCTION public.set_org_id();

-- Updated_at trigger
CREATE TRIGGER update_forms_updated_at
  BEFORE UPDATE ON public.forms
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
