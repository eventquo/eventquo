
-- Add the missing cover_photo_url column
ALTER TABLE public.trips ADD COLUMN cover_photo_url text;

-- Add missing update policy for storage
CREATE POLICY "Admins can update itinerary files"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'itinerary-files' AND (SELECT public.is_admin()));
