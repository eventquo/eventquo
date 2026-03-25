
-- Event task templates: reusable task blueprints
CREATE TABLE public.event_task_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.event_task_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own org task templates"
  ON public.event_task_templates
  FOR ALL
  TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Template items: individual tasks within a template
CREATE TABLE public.event_task_template_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_id UUID REFERENCES public.event_task_templates(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  assignee_label TEXT NOT NULL DEFAULT 'Planner',
  days_before_event INT NOT NULL DEFAULT 7,
  priority TEXT NOT NULL DEFAULT 'medium',
  category TEXT NOT NULL DEFAULT 'General',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.event_task_template_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage template items via template"
  ON public.event_task_template_items
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.event_task_templates t
      WHERE t.id = template_id AND t.org_id = public.get_user_org_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.event_task_templates t
      WHERE t.id = template_id AND t.org_id = public.get_user_org_id()
    )
  );

-- Auto-update updated_at
CREATE TRIGGER update_event_task_templates_updated_at
  BEFORE UPDATE ON public.event_task_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
