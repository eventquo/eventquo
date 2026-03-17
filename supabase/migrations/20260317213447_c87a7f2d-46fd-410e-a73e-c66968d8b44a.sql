-- Create template_categories table
CREATE TABLE public.template_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  color text NOT NULL DEFAULT '#3b82f6',
  sort_order integer NOT NULL DEFAULT 0,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.template_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own org template categories"
ON public.template_categories
FOR ALL
TO authenticated
USING (org_id = public.get_user_org_id())
WITH CHECK (org_id = public.get_user_org_id());

-- Add category_id to message_templates
ALTER TABLE public.message_templates ADD COLUMN category_id uuid REFERENCES public.template_categories(id) ON DELETE SET NULL;

-- Trigger for updated_at
CREATE TRIGGER update_template_categories_updated_at
  BEFORE UPDATE ON public.template_categories
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();