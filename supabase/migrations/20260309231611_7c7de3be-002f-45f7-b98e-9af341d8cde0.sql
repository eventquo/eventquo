
-- Event-specific todos for the Event To-Do List add-on
CREATE TABLE public.event_todos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  assigned_client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  priority text NOT NULL DEFAULT 'medium',
  status text NOT NULL DEFAULT 'open',
  due_date date,
  completed_at timestamp with time zone,
  created_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.event_todos ENABLE ROW LEVEL SECURITY;

-- Admins manage their org's event todos
CREATE POLICY "Admins manage org event todos" ON public.event_todos
  FOR ALL TO authenticated
  USING (is_admin() AND org_id = get_user_org_id() OR is_super_admin())
  WITH CHECK (is_admin() AND org_id = get_user_org_id() OR is_super_admin());

-- Clients can view todos assigned to them
CREATE POLICY "Clients view assigned event todos" ON public.event_todos
  FOR SELECT TO authenticated
  USING (assigned_client_id = get_client_id_for_user());

-- Auto-set org_id
CREATE TRIGGER set_event_todos_org_id
  BEFORE INSERT ON public.event_todos
  FOR EACH ROW
  EXECUTE FUNCTION set_org_id();

-- Auto-update updated_at
CREATE TRIGGER update_event_todos_updated_at
  BEFORE UPDATE ON public.event_todos
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
