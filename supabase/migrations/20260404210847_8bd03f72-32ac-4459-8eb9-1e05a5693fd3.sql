
-- Vendors attached to an event for sneak peek sending
CREATE TABLE public.sneak_peek_vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(trip_id, vendor_id)
);

ALTER TABLE public.sneak_peek_vendors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage sneak peek vendors"
  ON public.sneak_peek_vendors FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Sneak peek gallery folders (separate from main gallery)
CREATE TABLE public.sneak_peek_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  folder_id text NOT NULL,
  folder_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(trip_id)
);

ALTER TABLE public.sneak_peek_folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage sneak peek folders"
  ON public.sneak_peek_folders FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());
