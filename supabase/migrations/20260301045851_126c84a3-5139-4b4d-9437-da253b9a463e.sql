
-- Agreement templates table
CREATE TABLE public.agreement_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.agreement_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org agreement templates"
  ON public.agreement_templates FOR ALL
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

CREATE TRIGGER set_agreement_templates_org_id
  BEFORE INSERT ON public.agreement_templates
  FOR EACH ROW EXECUTE FUNCTION set_org_id();

CREATE TRIGGER update_agreement_templates_updated_at
  BEFORE UPDATE ON public.agreement_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
