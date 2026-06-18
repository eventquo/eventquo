ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS brand_preset_id uuid REFERENCES public.persona_presets(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS trips_brand_preset_id_idx ON public.trips(brand_preset_id);

CREATE TABLE IF NOT EXISTS public.org_brand_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  preset_id uuid NOT NULL REFERENCES public.persona_presets(id) ON DELETE CASCADE,
  name text,
  logo_url text,
  monogram_url text,
  brand_color text,
  tagline text,
  contact_email text,
  contact_phone text,
  social_website text,
  mailing_address text,
  email_from_name text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (org_id, preset_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_brand_identities TO authenticated;
GRANT ALL ON public.org_brand_identities TO service_role;
GRANT SELECT ON public.org_brand_identities TO anon;

ALTER TABLE public.org_brand_identities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins manage their brand identities"
  ON public.org_brand_identities
  FOR ALL
  TO authenticated
  USING (public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin())
  WITH CHECK (public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin());

CREATE POLICY "Public can read brand identities"
  ON public.org_brand_identities
  FOR SELECT
  TO anon
  USING (true);

CREATE TRIGGER update_org_brand_identities_updated_at
  BEFORE UPDATE ON public.org_brand_identities
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();