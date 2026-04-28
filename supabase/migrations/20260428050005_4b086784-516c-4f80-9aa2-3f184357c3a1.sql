-- ============================================================
-- FIX 1: can_view_profile cross-org exposure
-- Restrict 'admin' branch to only profiles sharing same org
-- super_admin retains global access
-- ============================================================
CREATE OR REPLACE FUNCTION public.can_view_profile(_profile_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    -- Self-access
    auth.uid() = _profile_id
    -- Super admin: global
    OR EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'super_admin'
    )
    -- Org admin: only profiles of users sharing one of caller's admin orgs
    OR EXISTS (
      SELECT 1
      FROM public.user_roles caller
      JOIN public.user_roles target ON target.org_id = caller.org_id
      WHERE caller.user_id = auth.uid()
        AND caller.role = 'admin'
        AND target.user_id = _profile_id
        AND caller.org_id IS NOT NULL
    )
    -- Staff: profiles of org owners whose trips they're assigned to
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'staff'
      AND EXISTS (
        SELECT 1 FROM public.staff_assignments sa
        JOIN public.itinerary_blocks ib ON ib.id = sa.block_id
        JOIN public.trips t ON t.id = ib.trip_id
        JOIN public.organizations o ON o.id = t.org_id
        WHERE sa.user_id = auth.uid() AND o.owner_id = _profile_id
      )
    )
    -- Vendor: profiles of org owners whose trips they have items on
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid() AND ur.role = 'vendor'
      AND EXISTS (
        SELECT 1 FROM public.itinerary_items ii
        JOIN public.trips t ON t.id = ii.trip_id
        JOIN public.organizations o ON o.id = t.org_id
        WHERE ii.vendor_id IN (SELECT id FROM public.vendors WHERE user_id = auth.uid())
          AND o.owner_id = _profile_id
      )
    );
$function$;

-- ============================================================
-- FIX 2: Realtime broadcast/presence channel scoping
-- The current policies allow ANY authenticated user to subscribe
-- to or broadcast on ANY topic. This is unsafe for Broadcast/
-- Presence features. Postgres Changes are NOT affected by these
-- policies (they're gated by RLS on the underlying tables), so
-- existing realtime data subscriptions in this app continue to
-- work via table-level RLS.
--
-- New rule: a user may only subscribe to or broadcast on a topic
-- if the topic string contains either:
--   - their own auth.uid()::text, OR
--   - their org_id (admin or staff)
-- ============================================================

DROP POLICY IF EXISTS "Authenticated can broadcast to realtime topics" ON realtime.messages;
DROP POLICY IF EXISTS "Authenticated can subscribe to realtime topics" ON realtime.messages;

CREATE POLICY "Scoped broadcast access"
  ON realtime.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (
      realtime.topic() LIKE '%' || auth.uid()::text || '%'
      OR (
        public.get_user_org_id() IS NOT NULL
        AND realtime.topic() LIKE '%' || public.get_user_org_id()::text || '%'
      )
      OR (
        public.get_staff_org_id() IS NOT NULL
        AND realtime.topic() LIKE '%' || public.get_staff_org_id()::text || '%'
      )
      OR public.is_super_admin()
    )
  );

CREATE POLICY "Scoped subscribe access"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      realtime.topic() LIKE '%' || auth.uid()::text || '%'
      OR (
        public.get_user_org_id() IS NOT NULL
        AND realtime.topic() LIKE '%' || public.get_user_org_id()::text || '%'
      )
      OR (
        public.get_staff_org_id() IS NOT NULL
        AND realtime.topic() LIKE '%' || public.get_staff_org_id()::text || '%'
      )
      OR public.is_super_admin()
    )
  );