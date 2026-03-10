
-- Add category to event_todos
ALTER TABLE public.event_todos
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'general';

-- Create event_todo_notes table
CREATE TABLE public.event_todo_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  todo_id uuid NOT NULL REFERENCES public.event_todos(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id),
  user_id uuid NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.event_todo_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org todo notes"
  ON public.event_todo_notes FOR ALL TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Enable realtime for notes so others get alerts
ALTER PUBLICATION supabase_realtime ADD TABLE public.event_todo_notes;
