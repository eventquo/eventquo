
-- 1) Extend trip_vendors to be item-centric
ALTER TABLE public.trip_vendors
  ADD COLUMN IF NOT EXISTS item_name text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS estimated_budget numeric DEFAULT 0;

-- Make vendor_id nullable so we can have standalone expenses
ALTER TABLE public.trip_vendors ALTER COLUMN vendor_id DROP NOT NULL;

-- Drop unique (trip_id, vendor_id) constraint to allow multiple line items per vendor
ALTER TABLE public.trip_vendors DROP CONSTRAINT IF EXISTS trip_vendors_trip_id_vendor_id_key;

-- Backfill item_name and category from linked vendor where missing
UPDATE public.trip_vendors tv
SET item_name = v.name,
    category = COALESCE(tv.category, v.category)
FROM public.vendors v
WHERE tv.vendor_id = v.id
  AND (tv.item_name IS NULL OR tv.item_name = '');

-- 2) Org-level budget categories
CREATE TABLE IF NOT EXISTS public.event_budget_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, name)
);

CREATE INDEX IF NOT EXISTS idx_event_budget_categories_org ON public.event_budget_categories(org_id, sort_order);

ALTER TABLE public.event_budget_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage org budget categories" ON public.event_budget_categories;
CREATE POLICY "Admins manage org budget categories"
  ON public.event_budget_categories
  USING ((public.is_admin() AND org_id = public.get_user_org_id()) OR public.is_super_admin())
  WITH CHECK ((public.is_admin() AND org_id = public.get_user_org_id()) OR public.is_super_admin());

DROP POLICY IF EXISTS "Org members read budget categories" ON public.event_budget_categories;
CREATE POLICY "Org members read budget categories"
  ON public.event_budget_categories FOR SELECT
  USING (
    org_id = public.get_user_org_id()
    OR org_id = public.get_staff_org_id()
    OR public.is_super_admin()
  );

CREATE TRIGGER trg_event_budget_categories_updated
  BEFORE UPDATE ON public.event_budget_categories
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed defaults helper. Idempotent. Called by client on first load if empty.
CREATE OR REPLACE FUNCTION public.seed_default_budget_categories(_org_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _exists boolean;
  _names text[] := ARRAY[
    'Venue','Catering','Photography & Video','Music & Entertainment',
    'Florals','Decor','Attire','Beauty','Stationery','Transportation',
    'Officiant','Rentals','Gifts & Favors','Other'
  ];
  i int;
BEGIN
  -- Verify caller is admin of that org or super admin
  IF NOT (public.is_super_admin() OR public.user_is_admin_of_org(auth.uid(), _org_id)) THEN
    RETURN;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.event_budget_categories WHERE org_id = _org_id) INTO _exists;
  IF _exists THEN RETURN; END IF;

  FOR i IN 1 .. array_length(_names, 1) LOOP
    INSERT INTO public.event_budget_categories (org_id, name, sort_order, is_default)
    VALUES (_org_id, _names[i], i * 10, true)
    ON CONFLICT (org_id, name) DO NOTHING;
  END LOOP;
END;
$$;

-- 3) Per-event category targets
CREATE TABLE IF NOT EXISTS public.trip_category_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  category text NOT NULL,
  target_amount numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (trip_id, category)
);

CREATE INDEX IF NOT EXISTS idx_trip_category_targets_trip ON public.trip_category_targets(trip_id);

ALTER TABLE public.trip_category_targets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage trip category targets" ON public.trip_category_targets;
CREATE POLICY "Admins manage trip category targets"
  ON public.trip_category_targets
  USING ((public.is_admin() AND public.admin_owns_trip(trip_id)) OR public.is_super_admin())
  WITH CHECK ((public.is_admin() AND public.admin_owns_trip(trip_id)) OR public.is_super_admin());

DROP POLICY IF EXISTS "Clients view own trip targets" ON public.trip_category_targets;
CREATE POLICY "Clients view own trip targets"
  ON public.trip_category_targets FOR SELECT
  USING (public.client_has_trip_access(trip_id));

DROP POLICY IF EXISTS "Staff view assigned trip targets" ON public.trip_category_targets;
CREATE POLICY "Staff view assigned trip targets"
  ON public.trip_category_targets FOR SELECT
  USING (public.is_staff() AND public.staff_has_trip_access(trip_id));

CREATE TRIGGER trg_trip_category_targets_updated
  BEFORE UPDATE ON public.trip_category_targets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
