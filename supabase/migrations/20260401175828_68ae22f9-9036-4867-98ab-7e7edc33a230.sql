CREATE TABLE public.wedding_websites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  client_id uuid REFERENCES public.clients(id) ON DELETE CASCADE NOT NULL,
  trip_id uuid REFERENCES public.trips(id) ON DELETE SET NULL,
  org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  template text NOT NULL DEFAULT 'classic',
  couple_names text NOT NULL DEFAULT '',
  about_text text DEFAULT '',
  wedding_date text,
  venue_name text,
  venue_address text,
  hero_image_url text,
  gallery_images jsonb DEFAULT '[]'::jsonb,
  sections jsonb DEFAULT '["hero","about","details","gallery","rsvp"]'::jsonb,
  color_accent text DEFAULT '#c9a96e',
  font_pair text DEFAULT 'serif',
  is_published boolean DEFAULT false,
  password text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.wedding_websites ENABLE ROW LEVEL SECURITY;

-- Clients can view their own websites
CREATE POLICY "Clients can view own wedding websites"
  ON public.wedding_websites FOR SELECT
  TO authenticated
  USING (
    client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
    OR org_id IN (SELECT org_id FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
  );

-- Clients can insert their own websites
CREATE POLICY "Clients can create wedding websites"
  ON public.wedding_websites FOR INSERT
  TO authenticated
  WITH CHECK (
    client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
  );

-- Clients can update their own websites
CREATE POLICY "Clients can update own wedding websites"
  ON public.wedding_websites FOR UPDATE
  TO authenticated
  USING (
    client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
  );

-- Clients can delete their own websites
CREATE POLICY "Clients can delete own wedding websites"
  ON public.wedding_websites FOR DELETE
  TO authenticated
  USING (
    client_id IN (SELECT id FROM public.clients WHERE user_id = auth.uid())
  );

-- Public read for published websites (used by the public route)
CREATE POLICY "Public can view published wedding websites"
  ON public.wedding_websites FOR SELECT
  TO anon
  USING (is_published = true);

-- Trigger for updated_at
CREATE TRIGGER update_wedding_websites_updated_at
  BEFORE UPDATE ON public.wedding_websites
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Storage bucket for wedding website images
INSERT INTO storage.buckets (id, name, public) VALUES ('wedding-sites', 'wedding-sites', true);

-- Storage policies
CREATE POLICY "Authenticated users can upload wedding images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'wedding-sites');

CREATE POLICY "Anyone can view wedding images"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'wedding-sites');

CREATE POLICY "Authenticated users can update own wedding images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'wedding-sites');

CREATE POLICY "Authenticated users can delete own wedding images"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'wedding-sites');