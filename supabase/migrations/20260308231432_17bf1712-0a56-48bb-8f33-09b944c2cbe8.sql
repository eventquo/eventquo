
-- Create todo_notes table for task activity/notes timeline
CREATE TABLE public.todo_notes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  todo_id UUID NOT NULL REFERENCES public.todos(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.todo_notes ENABLE ROW LEVEL SECURITY;

-- RLS: Admins manage notes for todos in their org
CREATE POLICY "Admins manage org todo notes"
  ON public.todo_notes
  FOR ALL
  TO authenticated
  USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM public.todos t WHERE t.id = todo_notes.todo_id AND t.org_id = get_user_org_id()
    )) OR is_super_admin()
  )
  WITH CHECK (
    (is_admin() AND EXISTS (
      SELECT 1 FROM public.todos t WHERE t.id = todo_notes.todo_id AND t.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- Staff can view and add notes on todos in their org
CREATE POLICY "Staff manage org todo notes"
  ON public.todo_notes
  FOR ALL
  TO authenticated
  USING (
    is_staff() AND EXISTS (
      SELECT 1 FROM public.todos t WHERE t.id = todo_notes.todo_id AND t.org_id = get_staff_org_id()
    )
  )
  WITH CHECK (
    is_staff() AND EXISTS (
      SELECT 1 FROM public.todos t WHERE t.id = todo_notes.todo_id AND t.org_id = get_staff_org_id()
    )
  );
