
-- ============================================================================
-- 1. Make proof-files bucket PRIVATE and add org-scoped storage policies
-- ============================================================================

UPDATE storage.buckets SET public = false WHERE id = 'proof-files';

-- Drop overly-permissive existing policies on proof-files
DO $$
DECLARE pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND (policyname ILIKE '%proof%' OR policyname ILIKE '%proof file%')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

-- SELECT: org admins/staff for their org, OR clients whose trip references the proof_set
CREATE POLICY "Org members can read own proof files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'proof-files'
  AND (storage.foldername(name))[1] = public.get_user_org_id()::text
);

CREATE POLICY "Staff can read proof files in their org"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'proof-files'
  AND (storage.foldername(name))[1] = public.get_staff_org_id()::text
);

CREATE POLICY "Super admins can read all proof files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'proof-files'
  AND public.is_super_admin()
);

-- Clients can read proof files belonging to a proof_set whose trip they have access to
CREATE POLICY "Clients can read proof files for accessible trips"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'proof-files'
  AND EXISTS (
    SELECT 1
    FROM public.proof_images pi
    JOIN public.proof_sets ps ON ps.id = pi.proof_set_id
    WHERE pi.file_url LIKE '%' || storage.objects.name
      AND public.client_has_trip_access(ps.trip_id)
  )
);

-- INSERT: org admins, scoped to their org folder
CREATE POLICY "Org admins can upload proof files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'proof-files'
  AND (storage.foldername(name))[1] = public.get_user_org_id()::text
);

-- DELETE: org admins, scoped to their org folder
CREATE POLICY "Org admins can delete own proof files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'proof-files'
  AND (storage.foldername(name))[1] = public.get_user_org_id()::text
);

-- UPDATE (rename/move): org admins, scoped
CREATE POLICY "Org admins can update own proof files"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'proof-files'
  AND (storage.foldername(name))[1] = public.get_user_org_id()::text
);

-- ============================================================================
-- 2. Realtime channel authorization — restrict who can subscribe to topics
-- ============================================================================

-- Enable RLS on realtime.messages (idempotent)
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

-- Drop any prior overly-permissive policies we created
DROP POLICY IF EXISTS "Authenticated users can read realtime messages" ON realtime.messages;
DROP POLICY IF EXISTS "Authenticated users can write realtime messages" ON realtime.messages;
DROP POLICY IF EXISTS "Authenticated can subscribe to realtime topics" ON realtime.messages;
DROP POLICY IF EXISTS "Authenticated can broadcast to realtime topics" ON realtime.messages;

-- Only authenticated users may subscribe / broadcast.
-- Per-row data access is still gated by RLS on the underlying postgres tables
-- (chat_messages, emails, sms_log, todos, support_messages, event_guests, etc.),
-- so a subscriber will only receive change events for rows their table-level RLS allows.
CREATE POLICY "Authenticated can subscribe to realtime topics"
ON realtime.messages
FOR SELECT
TO authenticated
USING ( (SELECT auth.uid()) IS NOT NULL );

CREATE POLICY "Authenticated can broadcast to realtime topics"
ON realtime.messages
FOR INSERT
TO authenticated
WITH CHECK ( (SELECT auth.uid()) IS NOT NULL );
