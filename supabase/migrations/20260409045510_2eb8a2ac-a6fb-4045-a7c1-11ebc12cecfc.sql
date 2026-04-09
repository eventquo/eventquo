
CREATE TABLE public.trip_file_folders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  folder_id TEXT NOT NULL,
  folder_name TEXT,
  provider TEXT NOT NULL DEFAULT 'google_drive',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.trip_file_folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own org file folders"
  ON public.trip_file_folders FOR SELECT
  TO authenticated
  USING (org_id = public.get_user_org_id());

CREATE POLICY "Users can create file folders in own org"
  ON public.trip_file_folders FOR INSERT
  TO authenticated
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Users can delete file folders in own org"
  ON public.trip_file_folders FOR DELETE
  TO authenticated
  USING (org_id = public.get_user_org_id());

CREATE INDEX idx_trip_file_folders_trip ON public.trip_file_folders(trip_id);
CREATE INDEX idx_trip_file_folders_org ON public.trip_file_folders(org_id);
