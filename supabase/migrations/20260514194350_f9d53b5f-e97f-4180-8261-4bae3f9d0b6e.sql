-- Track which Drive/Dropbox files are marked visible to clients
CREATE TABLE public.file_visibility (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL,
  trip_id UUID NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  client_id UUID NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google_drive','dropbox')),
  provider_file_id TEXT NOT NULL,
  file_name TEXT,
  mime_type TEXT,
  is_client_visible BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT file_visibility_scope_chk CHECK (
    (trip_id IS NOT NULL AND client_id IS NULL) OR
    (trip_id IS NULL AND client_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX file_visibility_trip_uniq ON public.file_visibility(org_id, trip_id, provider, provider_file_id) WHERE trip_id IS NOT NULL;
CREATE UNIQUE INDEX file_visibility_client_uniq ON public.file_visibility(org_id, client_id, provider, provider_file_id) WHERE client_id IS NOT NULL;
CREATE INDEX file_visibility_trip_idx ON public.file_visibility(trip_id) WHERE trip_id IS NOT NULL;
CREATE INDEX file_visibility_client_idx ON public.file_visibility(client_id) WHERE client_id IS NOT NULL;

ALTER TABLE public.file_visibility ENABLE ROW LEVEL SECURITY;

-- Org admins/staff: full access for their org
CREATE POLICY "Org members manage file visibility"
ON public.file_visibility FOR ALL
USING (org_id = public.get_user_org_id() OR public.is_super_admin())
WITH CHECK (org_id = public.get_user_org_id() OR public.is_super_admin());

-- Clients: can read visibility rows for their own trips
CREATE POLICY "Clients view their visible files"
ON public.file_visibility FOR SELECT
USING (
  is_client_visible = true AND (
    (trip_id IS NOT NULL AND public.client_has_trip_access(trip_id))
    OR (client_id IS NOT NULL AND client_id = public.get_client_id_for_user())
  )
);

CREATE TRIGGER update_file_visibility_updated_at
BEFORE UPDATE ON public.file_visibility
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();