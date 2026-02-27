
-- ==========================================================
-- PHASE 1B: Multi-Tenant Schema for EventFlow
-- ==========================================================

-- 1. Create organizations table
CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  owner_id uuid NOT NULL,
  stripe_customer_id text,
  stripe_subscription_id text,
  plan text NOT NULL DEFAULT 'trial',
  trial_ends_at timestamptz DEFAULT (now() + interval '14 days'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER update_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Add org_id to key tables
ALTER TABLE public.clients ADD COLUMN org_id uuid REFERENCES public.organizations(id);
ALTER TABLE public.vendors ADD COLUMN org_id uuid REFERENCES public.organizations(id);
ALTER TABLE public.trips ADD COLUMN org_id uuid REFERENCES public.organizations(id);
ALTER TABLE public.user_roles ADD COLUMN org_id uuid REFERENCES public.organizations(id);

-- 3. Helper: get current user's org
CREATE OR REPLACE FUNCTION public.get_user_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT org_id FROM public.user_roles
  WHERE user_id = auth.uid() AND role = 'admin'
  LIMIT 1
$$;

-- 4. Helper: is super admin
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(auth.uid(), 'super_admin')
$$;

-- ==========================================================
-- 5. RLS for organizations
-- ==========================================================
CREATE POLICY "Super admins manage all orgs"
  ON public.organizations FOR ALL
  USING (is_super_admin());

CREATE POLICY "Owners view own org"
  ON public.organizations FOR SELECT
  USING (owner_id = auth.uid());

CREATE POLICY "Owners update own org"
  ON public.organizations FOR UPDATE
  USING (owner_id = auth.uid());

-- ==========================================================
-- 6. Update admin RLS policies for org-scoping
-- ==========================================================

-- clients
DROP POLICY IF EXISTS "Admins manage clients" ON public.clients;
CREATE POLICY "Admins manage own org clients" ON public.clients
  FOR ALL USING (
    (is_admin() AND org_id = get_user_org_id()) OR is_super_admin()
  );

-- vendors
DROP POLICY IF EXISTS "Admins manage vendors" ON public.vendors;
CREATE POLICY "Admins manage own org vendors" ON public.vendors
  FOR ALL USING (
    (is_admin() AND org_id = get_user_org_id()) OR is_super_admin()
  );

-- trips
DROP POLICY IF EXISTS "Admins manage trips" ON public.trips;
CREATE POLICY "Admins manage own org trips" ON public.trips
  FOR ALL USING (
    (is_admin() AND org_id = get_user_org_id()) OR is_super_admin()
  );

-- payments
DROP POLICY IF EXISTS "Admins manage payments" ON public.payments;
CREATE POLICY "Admins manage org payments" ON public.payments
  FOR ALL USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM clients WHERE clients.id = payments.client_id AND clients.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- chat_messages
DROP POLICY IF EXISTS "Admins manage chat messages" ON public.chat_messages;
CREATE POLICY "Admins manage org chat messages" ON public.chat_messages
  FOR ALL USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM clients WHERE clients.id = chat_messages.client_id AND clients.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- client_comments
DROP POLICY IF EXISTS "Admins can manage client comments" ON public.client_comments;
CREATE POLICY "Admins manage org client comments" ON public.client_comments
  FOR ALL USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM clients WHERE clients.id = client_comments.client_id AND clients.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- vendor_communications
DROP POLICY IF EXISTS "Admins manage vendor comms" ON public.vendor_communications;
CREATE POLICY "Admins manage org vendor comms" ON public.vendor_communications
  FOR ALL USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM vendors WHERE vendors.id = vendor_communications.vendor_id AND vendors.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- vendor_files
DROP POLICY IF EXISTS "Admins manage vendor files" ON public.vendor_files;
CREATE POLICY "Admins manage org vendor files" ON public.vendor_files
  FOR ALL USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM vendors WHERE vendors.id = vendor_files.vendor_id AND vendors.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- itinerary_items
DROP POLICY IF EXISTS "Admins manage itinerary items" ON public.itinerary_items;
CREATE POLICY "Admins manage org itinerary items" ON public.itinerary_items
  FOR ALL USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM trips WHERE trips.id = itinerary_items.trip_id AND trips.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- itinerary_item_communications
DROP POLICY IF EXISTS "Admins manage item comms" ON public.itinerary_item_communications;
CREATE POLICY "Admins manage org item comms" ON public.itinerary_item_communications
  FOR ALL USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM itinerary_items ii JOIN trips t ON t.id = ii.trip_id
      WHERE ii.id = itinerary_item_communications.item_id AND t.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- itinerary_item_notes
DROP POLICY IF EXISTS "Admins manage item notes" ON public.itinerary_item_notes;
CREATE POLICY "Admins manage org item notes" ON public.itinerary_item_notes
  FOR ALL USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM itinerary_items ii JOIN trips t ON t.id = ii.trip_id
      WHERE ii.id = itinerary_item_notes.item_id AND t.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- trip_files
DROP POLICY IF EXISTS "Admins manage trip files" ON public.trip_files;
CREATE POLICY "Admins manage org trip files" ON public.trip_files
  FOR ALL USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM trips WHERE trips.id = trip_files.trip_id AND trips.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- trip_updates
DROP POLICY IF EXISTS "Admins manage trip updates" ON public.trip_updates;
CREATE POLICY "Admins manage org trip updates" ON public.trip_updates
  FOR ALL USING (
    (is_admin() AND EXISTS (
      SELECT 1 FROM trips WHERE trips.id = trip_updates.trip_id AND trips.org_id = get_user_org_id()
    )) OR is_super_admin()
  );

-- user_roles
DROP POLICY IF EXISTS "Admins manage roles" ON public.user_roles;
CREATE POLICY "Admins manage org roles" ON public.user_roles
  FOR ALL USING (
    (is_admin() AND org_id = get_user_org_id()) OR is_super_admin()
  );

-- page_views (super admin only)
DROP POLICY IF EXISTS "Admins can read page views" ON public.page_views;
CREATE POLICY "Super admins read page views" ON public.page_views
  FOR SELECT USING (is_super_admin());
