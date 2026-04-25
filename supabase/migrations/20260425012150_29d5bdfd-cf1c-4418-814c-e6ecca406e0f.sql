-- Allow super admins to manage files in the email-assets bucket
CREATE POLICY "Super admins can upload to email-assets"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'email-assets' AND public.is_super_admin());

CREATE POLICY "Super admins can update email-assets"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'email-assets' AND public.is_super_admin());

CREATE POLICY "Super admins can delete email-assets"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'email-assets' AND public.is_super_admin());