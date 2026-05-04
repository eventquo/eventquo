
ALTER TABLE public.itinerary_blocks
  ADD COLUMN IF NOT EXISTS client_visible boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS client_editable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS internal_notes text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'drafting';

ALTER TABLE public.block_events
  ADD COLUMN IF NOT EXISTS client_visible boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS client_editable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS internal_notes text,
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}'::text[];

-- Extend existing itinerary_templates
ALTER TABLE public.itinerary_templates
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS is_industry boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS payload jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Make sure RLS exists; add industry-visibility policy if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename='itinerary_templates'
    AND policyname='View industry itinerary templates'
  ) THEN
    EXECUTE 'CREATE POLICY "View industry itinerary templates"
      ON public.itinerary_templates FOR SELECT TO authenticated
      USING (is_industry = true)';
  END IF;
END $$;

-- ============ Itinerary Designs ============
CREATE TABLE IF NOT EXISTS public.itinerary_designs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  is_industry boolean NOT NULL DEFAULT false,
  canvas jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.itinerary_designs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View org and industry designs"
ON public.itinerary_designs FOR SELECT TO authenticated
USING (is_industry = true OR org_id = public.get_user_org_id() OR public.is_super_admin());

CREATE POLICY "Org admins manage own designs"
ON public.itinerary_designs FOR ALL TO authenticated
USING (org_id = public.get_user_org_id() OR public.is_super_admin())
WITH CHECK (org_id = public.get_user_org_id() OR public.is_super_admin());

CREATE TRIGGER update_itinerary_designs_updated_at
BEFORE UPDATE ON public.itinerary_designs
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ Comments ============
CREATE TABLE IF NOT EXISTS public.itinerary_event_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  block_event_id uuid REFERENCES public.block_events(id) ON DELETE CASCADE,
  block_id uuid REFERENCES public.itinerary_blocks(id) ON DELETE CASCADE,
  author_id uuid,
  author_role text NOT NULL DEFAULT 'admin',
  author_name text,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.itinerary_event_comments ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_iec_event ON public.itinerary_event_comments(block_event_id);
CREATE INDEX IF NOT EXISTS idx_iec_trip ON public.itinerary_event_comments(trip_id);

CREATE POLICY "Read org or client comments"
ON public.itinerary_event_comments FOR SELECT TO authenticated
USING (org_id = public.get_user_org_id() OR public.is_super_admin() OR public.client_has_trip_access(trip_id));

CREATE POLICY "Insert org or client comments"
ON public.itinerary_event_comments FOR INSERT TO authenticated
WITH CHECK (org_id = public.get_user_org_id() OR public.client_has_trip_access(trip_id));

CREATE POLICY "Authors and admins delete comments"
ON public.itinerary_event_comments FOR DELETE TO authenticated
USING (author_id = auth.uid() OR org_id = public.get_user_org_id() OR public.is_super_admin());

-- ============ Activity ============
CREATE TABLE IF NOT EXISTS public.itinerary_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  block_event_id uuid REFERENCES public.block_events(id) ON DELETE CASCADE,
  block_id uuid REFERENCES public.itinerary_blocks(id) ON DELETE CASCADE,
  user_id uuid,
  actor_role text NOT NULL DEFAULT 'admin',
  action text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ms_spent integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.itinerary_activity ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_ia_trip ON public.itinerary_activity(trip_id);

CREATE POLICY "Read org or client activity"
ON public.itinerary_activity FOR SELECT TO authenticated
USING (org_id = public.get_user_org_id() OR public.is_super_admin() OR public.client_has_trip_access(trip_id));

CREATE POLICY "Insert org or client activity"
ON public.itinerary_activity FOR INSERT TO authenticated
WITH CHECK (org_id = public.get_user_org_id() OR public.client_has_trip_access(trip_id));

-- ============ Reminders ============
CREATE TABLE IF NOT EXISTS public.itinerary_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  block_event_id uuid REFERENCES public.block_events(id) ON DELETE CASCADE,
  block_id uuid REFERENCES public.itinerary_blocks(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email','sms')),
  offset_minutes integer NOT NULL DEFAULT -60,
  recipients jsonb NOT NULL DEFAULT '[]'::jsonb,
  template text,
  is_active boolean NOT NULL DEFAULT true,
  last_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.itinerary_reminders ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_ir_trip ON public.itinerary_reminders(trip_id);

CREATE POLICY "Admins manage org reminders"
ON public.itinerary_reminders FOR ALL TO authenticated
USING (org_id = public.get_user_org_id() OR public.is_super_admin())
WITH CHECK (org_id = public.get_user_org_id() OR public.is_super_admin());

CREATE TRIGGER update_itinerary_reminders_updated_at
BEFORE UPDATE ON public.itinerary_reminders
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
