
-- Booking pages: one per team member
CREATE TABLE public.booking_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Meeting',
  description TEXT,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  buffer_minutes INTEGER NOT NULL DEFAULT 0,
  min_notice_hours INTEGER NOT NULL DEFAULT 1,
  max_advance_days INTEGER NOT NULL DEFAULT 60,
  is_active BOOLEAN NOT NULL DEFAULT true,
  color TEXT DEFAULT '#7c3aed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(org_id, slug)
);

-- Weekly availability hours per booking page
CREATE TABLE public.availability_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_page_id UUID NOT NULL REFERENCES public.booking_pages(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL DEFAULT '09:00',
  end_time TIME NOT NULL DEFAULT '17:00',
  is_available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Custom intake questions
CREATE TABLE public.appointment_intake_fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_page_id UUID NOT NULL REFERENCES public.booking_pages(id) ON DELETE CASCADE,
  field_name TEXT NOT NULL,
  field_type TEXT NOT NULL DEFAULT 'text',
  is_required BOOLEAN NOT NULL DEFAULT false,
  field_options JSONB,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Booked appointments
CREATE TABLE public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  booking_page_id UUID NOT NULL REFERENCES public.booking_pages(id) ON DELETE CASCADE,
  host_user_id UUID NOT NULL REFERENCES auth.users(id),
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  guest_phone TEXT,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed',
  intake_responses JSONB,
  notes TEXT,
  cancelled_at TIMESTAMPTZ,
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Calendar connections for availability sync
CREATE TABLE public.calendar_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  account_email TEXT,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  calendar_id TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, provider, account_email)
);

-- Add appointments module
INSERT INTO public.org_modules (org_id, module_key, enabled)
SELECT id, 'appointments', false FROM public.organizations
ON CONFLICT DO NOTHING;

-- RLS
ALTER TABLE public.booking_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_intake_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_connections ENABLE ROW LEVEL SECURITY;

-- Booking pages: admins of the org can CRUD
CREATE POLICY "Admins manage booking pages" ON public.booking_pages
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Public read for active booking pages (for embed/public page)
CREATE POLICY "Public can view active booking pages" ON public.booking_pages
  FOR SELECT TO anon
  USING (is_active = true);

-- Availability: admins manage, public read via booking page
CREATE POLICY "Admins manage availability" ON public.availability_schedules
  FOR ALL TO authenticated
  USING (booking_page_id IN (SELECT id FROM public.booking_pages WHERE org_id = public.get_user_org_id()))
  WITH CHECK (booking_page_id IN (SELECT id FROM public.booking_pages WHERE org_id = public.get_user_org_id()));

CREATE POLICY "Public can view availability" ON public.availability_schedules
  FOR SELECT TO anon
  USING (booking_page_id IN (SELECT id FROM public.booking_pages WHERE is_active = true));

-- Intake fields: admins manage, public read
CREATE POLICY "Admins manage intake fields" ON public.appointment_intake_fields
  FOR ALL TO authenticated
  USING (booking_page_id IN (SELECT id FROM public.booking_pages WHERE org_id = public.get_user_org_id()))
  WITH CHECK (booking_page_id IN (SELECT id FROM public.booking_pages WHERE org_id = public.get_user_org_id()));

CREATE POLICY "Public can view intake fields" ON public.appointment_intake_fields
  FOR SELECT TO anon
  USING (booking_page_id IN (SELECT id FROM public.booking_pages WHERE is_active = true));

-- Appointments: admins can view/manage their org's appointments
CREATE POLICY "Admins manage appointments" ON public.appointments
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Public can insert appointments (booking)
CREATE POLICY "Public can book appointments" ON public.appointments
  FOR INSERT TO anon
  WITH CHECK (true);

-- Calendar connections: users manage their own
CREATE POLICY "Users manage own calendar connections" ON public.calendar_connections
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Triggers for updated_at
CREATE TRIGGER set_booking_pages_updated_at BEFORE UPDATE ON public.booking_pages FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER set_appointments_updated_at BEFORE UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER set_calendar_connections_updated_at BEFORE UPDATE ON public.calendar_connections FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Auto-set org_id on booking_pages
CREATE TRIGGER set_booking_pages_org_id BEFORE INSERT ON public.booking_pages FOR EACH ROW EXECUTE FUNCTION set_org_id();
CREATE TRIGGER set_appointments_org_id BEFORE INSERT ON public.appointments FOR EACH ROW EXECUTE FUNCTION set_org_id();
