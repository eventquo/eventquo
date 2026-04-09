
-- Create todo_lists table
CREATE TABLE public.todo_lists (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  list_type TEXT NOT NULL DEFAULT 'custom', -- 'system' or 'custom'
  system_key TEXT, -- 'general', 'event_todos' for system lists
  icon TEXT DEFAULT 'list',
  color TEXT DEFAULT '#6366f1',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(org_id, system_key)
);

-- Enable RLS
ALTER TABLE public.todo_lists ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Users can view their org lists"
  ON public.todo_lists FOR SELECT TO authenticated
  USING (org_id IN (SELECT org_id FROM public.user_roles WHERE user_id = auth.uid()));

CREATE POLICY "Users can create lists in their org"
  ON public.todo_lists FOR INSERT TO authenticated
  WITH CHECK (org_id IN (SELECT org_id FROM public.user_roles WHERE user_id = auth.uid()));

CREATE POLICY "Users can update their org lists"
  ON public.todo_lists FOR UPDATE TO authenticated
  USING (org_id IN (SELECT org_id FROM public.user_roles WHERE user_id = auth.uid()));

CREATE POLICY "Users can delete custom lists in their org"
  ON public.todo_lists FOR DELETE TO authenticated
  USING (org_id IN (SELECT org_id FROM public.user_roles WHERE user_id = auth.uid()) AND list_type = 'custom');

-- Prevent deleting system lists via trigger
CREATE OR REPLACE FUNCTION public.prevent_system_list_delete()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.list_type = 'system' THEN
    RAISE EXCEPTION 'Cannot delete system lists';
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER prevent_system_list_delete_trigger
  BEFORE DELETE ON public.todo_lists
  FOR EACH ROW EXECUTE FUNCTION public.prevent_system_list_delete();

-- Updated_at trigger
CREATE TRIGGER update_todo_lists_updated_at
  BEFORE UPDATE ON public.todo_lists
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Add list_id to todos table
ALTER TABLE public.todos ADD COLUMN list_id UUID REFERENCES public.todo_lists(id) ON DELETE SET NULL;

-- Create index for performance
CREATE INDEX idx_todos_list_id ON public.todos(list_id);
CREATE INDEX idx_todo_lists_org_id ON public.todo_lists(org_id);
