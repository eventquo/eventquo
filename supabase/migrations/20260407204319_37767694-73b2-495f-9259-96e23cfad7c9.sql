
-- Create dropbox_connections table (mirrors google_drive_connections)
CREATE TABLE public.dropbox_connections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  connected_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(org_id)
);

ALTER TABLE public.dropbox_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage their org Dropbox connection"
  ON public.dropbox_connections
  FOR ALL
  TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Add provider column to gallery_folders so we know which service stores photos
ALTER TABLE public.gallery_folders ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'google_drive';
