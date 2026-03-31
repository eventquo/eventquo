
-- Create a public storage bucket for rental item images
INSERT INTO storage.buckets (id, name, public) VALUES ('rental-images', 'rental-images', true);

-- Allow authenticated users to upload to rental-images bucket
CREATE POLICY "Authenticated users can upload rental images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'rental-images');

-- Allow public read access
CREATE POLICY "Public can view rental images"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'rental-images');

-- Allow authenticated users to update/delete their uploads
CREATE POLICY "Authenticated users can manage rental images"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'rental-images');
