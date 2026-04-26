-- ===========================================================================
-- Security fixes: org-scoped RLS for block_event_tags, event_guest_fields,
-- rental-images storage, and function search_path hardening.
-- ===========================================================================

-- 1) block_event_tags: scope admin/staff access to their own org via the
--    block_events -> itinerary_blocks -> trips chain.
DROP POLICY IF EXISTS "Admins manage block_event_tags" ON public.block_event_tags;
DROP POLICY IF EXISTS "Staff view block_event_tags" ON public.block_event_tags;

CREATE POLICY "Admins manage block_event_tags in own org"
ON public.block_event_tags
FOR ALL
TO authenticated
USING (
  public.is_admin()
  AND EXISTS (
    SELECT 1
    FROM public.block_events be
    JOIN public.itinerary_blocks ib ON ib.id = be.block_id
    JOIN public.trips t ON t.id = ib.trip_id
    WHERE be.id = block_event_tags.block_event_id
      AND t.org_id = public.get_user_org_id()
  )
)
WITH CHECK (
  public.is_admin()
  AND EXISTS (
    SELECT 1
    FROM public.block_events be
    JOIN public.itinerary_blocks ib ON ib.id = be.block_id
    JOIN public.trips t ON t.id = ib.trip_id
    WHERE be.id = block_event_tags.block_event_id
      AND t.org_id = public.get_user_org_id()
  )
);

CREATE POLICY "Super admins manage all block_event_tags"
ON public.block_event_tags
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

CREATE POLICY "Staff view block_event_tags in own org"
ON public.block_event_tags
FOR SELECT
TO authenticated
USING (
  public.is_staff()
  AND EXISTS (
    SELECT 1
    FROM public.block_events be
    JOIN public.itinerary_blocks ib ON ib.id = be.block_id
    JOIN public.trips t ON t.id = ib.trip_id
    WHERE be.id = block_event_tags.block_event_id
      AND t.org_id = public.get_staff_org_id()
  )
);

-- 2) event_guest_fields: replace blanket "true" SELECT policy with one
--    scoped to the user's org or to clients who own the event.
DROP POLICY IF EXISTS "Authenticated can read guest fields" ON public.event_guest_fields;

CREATE POLICY "Org members can read own guest fields"
ON public.event_guest_fields
FOR SELECT
TO authenticated
USING (
  public.is_super_admin()
  OR EXISTS (
    SELECT 1 FROM public.trips t
    WHERE t.id = event_guest_fields.event_id
      AND (
        t.org_id = public.get_user_org_id()
        OR t.org_id = public.get_staff_org_id()
        OR t.client_id = public.get_client_id_for_user()
      )
  )
);

-- 3) rental-images storage policies: enforce org-scoped path prefix.
--    Path layout going forward: <org_id>/<uuid>.<ext>
DROP POLICY IF EXISTS "Authenticated users can upload rental images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can manage rental images" ON storage.objects;

CREATE POLICY "Org members can upload rental images"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'rental-images'
  AND (storage.foldername(name))[1] = public.get_user_org_id()::text
);

CREATE POLICY "Org members can update rental images"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'rental-images'
  AND (storage.foldername(name))[1] = public.get_user_org_id()::text
);

CREATE POLICY "Org members can delete rental images"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'rental-images'
  AND (storage.foldername(name))[1] = public.get_user_org_id()::text
);

-- 4) Lock down search_path on remaining mutable functions.
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public, pgmq;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public, pgmq;
