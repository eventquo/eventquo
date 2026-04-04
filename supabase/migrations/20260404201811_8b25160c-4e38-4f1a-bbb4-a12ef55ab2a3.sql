
-- Google Drive OAuth connections (org-level)
CREATE TABLE public.google_drive_connections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL UNIQUE,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ NOT NULL,
  connected_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.google_drive_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own org google drive"
  ON public.google_drive_connections FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Gallery folders linking events to Google Drive folders
CREATE TABLE public.gallery_folders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  folder_id TEXT NOT NULL,
  folder_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.gallery_folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own org gallery folders"
  ON public.gallery_folders FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Allow clients to view gallery folders for their trips
CREATE POLICY "Clients view gallery folders for their trips"
  ON public.gallery_folders FOR SELECT TO authenticated
  USING (
    trip_id IN (
      SELECT t.id FROM public.trips t
      JOIN public.clients c ON c.id = t.client_id
      WHERE c.user_id = auth.uid()
    )
  );

-- Client favorites
CREATE TABLE public.gallery_favorites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  file_id TEXT NOT NULL,
  user_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(trip_id, file_id, user_id)
);

ALTER TABLE public.gallery_favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own favorites"
  ON public.gallery_favorites FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins view org favorites"
  ON public.gallery_favorites FOR SELECT TO authenticated
  USING (org_id = public.get_user_org_id());

-- Triggers
CREATE TRIGGER update_google_drive_connections_updated_at
  BEFORE UPDATE ON public.google_drive_connections
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_gallery_folders_updated_at
  BEFORE UPDATE ON public.gallery_folders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
