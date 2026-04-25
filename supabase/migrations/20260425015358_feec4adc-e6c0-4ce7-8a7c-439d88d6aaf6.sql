-- Create email-assets bucket if it doesn't exist (used for blog uploads + email assets)
INSERT INTO storage.buckets (id, name, public)
VALUES ('email-assets', 'email-assets', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Public read policy (so blog images display on the marketing site)
DROP POLICY IF EXISTS "Public read email-assets" ON storage.objects;
CREATE POLICY "Public read email-assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'email-assets');