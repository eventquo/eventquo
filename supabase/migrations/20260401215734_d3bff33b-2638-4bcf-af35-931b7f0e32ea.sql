-- Allow super admins to manage org_modules
CREATE POLICY "Super admins manage all org modules"
ON public.org_modules
FOR ALL
TO authenticated
USING (is_super_admin())
WITH CHECK (is_super_admin());

-- Also allow super admins to read all org modules
CREATE POLICY "Super admins view all org modules"
ON public.org_modules
FOR SELECT
TO authenticated
USING (is_super_admin());

-- Allow super admins to upload avatars (for white-label logos stored in avatars bucket)
CREATE POLICY "Super admins upload avatars"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'avatars' AND is_super_admin());

-- Allow super admins to update avatars
CREATE POLICY "Super admins update avatars"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'avatars' AND is_super_admin());