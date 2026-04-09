
CREATE TABLE public.client_file_folders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  folder_id TEXT NOT NULL,
  folder_name TEXT,
  provider TEXT NOT NULL DEFAULT 'google_drive',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(client_id, org_id)
);

ALTER TABLE public.client_file_folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view their org contact file folders"
  ON public.client_file_folders FOR SELECT
  TO authenticated
  USING (org_id = public.get_user_org_id());

CREATE POLICY "Admins can create contact file folders"
  ON public.client_file_folders FOR INSERT
  TO authenticated
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Admins can delete contact file folders"
  ON public.client_file_folders FOR DELETE
  TO authenticated
  USING (org_id = public.get_user_org_id());
