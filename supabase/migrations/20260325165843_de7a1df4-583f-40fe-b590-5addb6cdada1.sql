
-- Event Guests table
CREATE TABLE public.event_guests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  org_id UUID REFERENCES public.organizations(id),
  name TEXT NOT NULL,
  email TEXT,
  category TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('confirmed', 'pending', 'declined')),
  notes TEXT,
  custom_fields JSONB DEFAULT '{}'::jsonb,
  table_assignment_id UUID,
  seat_index INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.event_guests ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Admins can manage guests" ON public.event_guests
  FOR ALL TO authenticated
  USING (public.is_admin() OR public.is_super_admin())
  WITH CHECK (public.is_admin() OR public.is_super_admin());

CREATE POLICY "Public RSVP read own" ON public.event_guests
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Public RSVP update own" ON public.event_guests
  FOR UPDATE TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- Auto-set org_id
CREATE TRIGGER set_event_guests_org_id
  BEFORE INSERT ON public.event_guests
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

-- Updated at trigger
CREATE TRIGGER update_event_guests_updated_at
  BEFORE UPDATE ON public.event_guests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Event guest custom field definitions
CREATE TABLE public.event_guest_fields (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  org_id UUID REFERENCES public.organizations(id),
  field_name TEXT NOT NULL,
  field_type TEXT NOT NULL DEFAULT 'text',
  field_options JSONB DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.event_guest_fields ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage guest fields" ON public.event_guest_fields
  FOR ALL TO authenticated
  USING (public.is_admin() OR public.is_super_admin())
  WITH CHECK (public.is_admin() OR public.is_super_admin());

CREATE POLICY "Public can read guest fields" ON public.event_guest_fields
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE TRIGGER set_event_guest_fields_org_id
  BEFORE INSERT ON public.event_guest_fields
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

-- Enable realtime for guests
ALTER PUBLICATION supabase_realtime ADD TABLE public.event_guests;
