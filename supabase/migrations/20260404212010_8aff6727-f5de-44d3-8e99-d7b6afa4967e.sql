
-- Sessions table for tracking photographer sessions with clients
CREATE TABLE public.event_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  org_id UUID REFERENCES public.organizations(id),
  session_type TEXT NOT NULL DEFAULT 'meeting',
  title TEXT NOT NULL,
  description TEXT,
  session_date DATE,
  start_time TEXT,
  end_time TEXT,
  location TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled',
  notes TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.event_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage event sessions" ON public.event_sessions
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE TRIGGER set_event_sessions_org_id BEFORE INSERT ON public.event_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

CREATE TRIGGER update_event_sessions_updated_at BEFORE UPDATE ON public.event_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Update persona presets: add sessions tab to photographer, remove event_vendors from hidden cards
UPDATE public.persona_presets
SET enabled_event_tabs = array_append(enabled_event_tabs, 'sessions'),
    hidden_event_cards = array_remove(hidden_event_cards, 'event_vendors')
WHERE name = 'Photographer';

UPDATE public.persona_presets
SET hidden_event_cards = array_remove(hidden_event_cards, 'event_vendors')
WHERE name = 'DJ';
