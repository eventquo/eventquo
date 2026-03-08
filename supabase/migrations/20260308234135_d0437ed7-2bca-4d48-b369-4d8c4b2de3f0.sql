-- Create flow-related types
CREATE TYPE flow_trigger_entity AS ENUM ('contact', 'vendor', 'event', 'staff');
CREATE TYPE flow_trigger_event AS ENUM ('created', 'tag_added', 'event_date', 'type_changed');
CREATE TYPE flow_action_type AS ENUM ('email', 'sms', 'phone', 'todo');
CREATE TYPE flow_status AS ENUM ('draft', 'live');
CREATE TYPE flow_enrollment_status AS ENUM ('active', 'completed', 'cancelled');
CREATE TYPE flow_step_run_status AS ENUM ('scheduled', 'completed', 'skipped');

-- Main flows table
CREATE TABLE public.flows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  status flow_status NOT NULL DEFAULT 'draft',
  trigger_entity flow_trigger_entity NOT NULL,
  trigger_event flow_trigger_event NOT NULL,
  conditions JSONB DEFAULT '{}',
  contact_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Individual steps within a flow
CREATE TABLE public.flow_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id UUID NOT NULL REFERENCES public.flows(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  action_type flow_action_type NOT NULL,
  delay_days INTEGER NOT NULL DEFAULT 0, -- Can be negative (before trigger date)
  delay_time TIME DEFAULT '09:00:00', -- Default 9am
  status flow_status NOT NULL DEFAULT 'live',
  subject TEXT,
  body TEXT,
  is_batch BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Tracks which records are enrolled in which flows
CREATE TABLE public.flow_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flow_id UUID NOT NULL REFERENCES public.flows(id) ON DELETE CASCADE,
  entity_type flow_trigger_entity NOT NULL,
  entity_id UUID NOT NULL, -- client_id, vendor_id, trip_id, or staff_user_id
  triggered_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  trigger_date DATE, -- The reference date (creation, tag add, event date, etc.)
  status flow_enrollment_status NOT NULL DEFAULT 'active',
  exit_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Tracks individual step executions 
CREATE TABLE public.flow_step_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES public.flow_enrollments(id) ON DELETE CASCADE,
  step_id UUID NOT NULL REFERENCES public.flow_steps(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_todo_id UUID REFERENCES public.todos(id) ON DELETE SET NULL,
  status flow_step_run_status NOT NULL DEFAULT 'scheduled',
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.flows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flow_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flow_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flow_step_runs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Admins manage org flows" ON public.flows
FOR ALL USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

CREATE POLICY "Admins manage org flow steps" ON public.flow_steps
FOR ALL USING ((is_admin() AND EXISTS (
  SELECT 1 FROM public.flows WHERE flows.id = flow_steps.flow_id AND org_id = get_user_org_id()
)) OR is_super_admin())
WITH CHECK ((is_admin() AND EXISTS (
  SELECT 1 FROM public.flows WHERE flows.id = flow_steps.flow_id AND org_id = get_user_org_id()
)) OR is_super_admin());

CREATE POLICY "Admins manage org flow enrollments" ON public.flow_enrollments
FOR ALL USING ((is_admin() AND EXISTS (
  SELECT 1 FROM public.flows WHERE flows.id = flow_enrollments.flow_id AND org_id = get_user_org_id()
)) OR is_super_admin())
WITH CHECK ((is_admin() AND EXISTS (
  SELECT 1 FROM public.flows WHERE flows.id = flow_enrollments.flow_id AND org_id = get_user_org_id()
)) OR is_super_admin());

CREATE POLICY "Admins manage org flow step runs" ON public.flow_step_runs
FOR ALL USING ((is_admin() AND EXISTS (
  SELECT 1 FROM public.flow_enrollments fe
  JOIN public.flows f ON f.id = fe.flow_id 
  WHERE fe.id = flow_step_runs.enrollment_id AND f.org_id = get_user_org_id()
)) OR is_super_admin())
WITH CHECK ((is_admin() AND EXISTS (
  SELECT 1 FROM public.flow_enrollments fe
  JOIN public.flows f ON f.id = fe.flow_id 
  WHERE fe.id = flow_step_runs.enrollment_id AND f.org_id = get_user_org_id()
)) OR is_super_admin());

-- Indexes for performance
CREATE INDEX idx_flow_enrollments_entity ON public.flow_enrollments(entity_type, entity_id);
CREATE INDEX idx_flow_enrollments_flow ON public.flow_enrollments(flow_id);
CREATE INDEX idx_flow_step_runs_scheduled ON public.flow_step_runs(scheduled_at) WHERE status = 'scheduled';
CREATE INDEX idx_flow_steps_flow_order ON public.flow_steps(flow_id, sort_order);

-- Trigger for updated_at
CREATE TRIGGER update_flows_updated_at BEFORE UPDATE ON public.flows
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_flow_steps_updated_at BEFORE UPDATE ON public.flow_steps
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_flow_enrollments_updated_at BEFORE UPDATE ON public.flow_enrollments
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger to auto-set org_id on flows
CREATE TRIGGER set_flows_org_id BEFORE INSERT ON public.flows
FOR EACH ROW EXECUTE FUNCTION public.set_org_id();