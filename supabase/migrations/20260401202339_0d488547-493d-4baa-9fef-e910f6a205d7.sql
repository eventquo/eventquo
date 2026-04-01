-- Allow anyone to view active forms (for public form pages and embeds)
CREATE POLICY "Public can view active forms"
ON public.forms
FOR SELECT
TO anon, authenticated
USING (is_active = true);

-- Allow anyone to read org branding for public form display
CREATE POLICY "Public can view org branding"
ON public.organizations
FOR SELECT
TO anon, authenticated
USING (true);