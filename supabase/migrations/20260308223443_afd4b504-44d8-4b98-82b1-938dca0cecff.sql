
-- Create priority enum
CREATE TYPE public.todo_priority AS ENUM ('low', 'medium', 'high', 'urgent');

-- Create status enum
CREATE TYPE public.todo_status AS ENUM ('open', 'in_progress', 'done', 'cancelled');

-- Create todos table
CREATE TABLE public.todos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  priority todo_priority NOT NULL DEFAULT 'medium',
  status todo_status NOT NULL DEFAULT 'open',
  due_date DATE,
  assigned_to UUID,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  completion_notes TEXT,
  created_by UUID NOT NULL,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.todos ENABLE ROW LEVEL SECURITY;

-- RLS: Admins manage org todos, super admins manage all
CREATE POLICY "Admins manage org todos"
  ON public.todos
  FOR ALL
  TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Staff can view todos assigned to them
CREATE POLICY "Staff view assigned todos"
  ON public.todos
  FOR SELECT
  TO authenticated
  USING (is_staff() AND assigned_to = auth.uid());

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.todos;
