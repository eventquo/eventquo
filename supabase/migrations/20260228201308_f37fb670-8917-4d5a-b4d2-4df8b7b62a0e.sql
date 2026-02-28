
-- Create agreements table
CREATE TABLE public.agreements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  org_id UUID REFERENCES public.organizations(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  signed_at TIMESTAMP WITH TIME ZONE,
  signed_by_name TEXT,
  signature_data TEXT,
  signature_method TEXT,
  signer_ip TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Auto-set org_id
CREATE TRIGGER set_agreement_org_id
BEFORE INSERT ON public.agreements
FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

-- Auto-update updated_at
CREATE TRIGGER update_agreements_updated_at
BEFORE UPDATE ON public.agreements
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS
ALTER TABLE public.agreements ENABLE ROW LEVEL SECURITY;

-- Admins manage org agreements
CREATE POLICY "Admins manage org agreements"
ON public.agreements FOR ALL
USING (
  (is_admin() AND org_id = get_user_org_id()) OR is_super_admin()
);

-- Clients view own agreements (via trip)
CREATE POLICY "Clients view own agreements"
ON public.agreements FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM trips t
    WHERE t.id = agreements.trip_id
    AND t.client_id = get_client_id_for_user()
  )
  OR
  EXISTS (
    SELECT 1 FROM trip_clients tc
    WHERE tc.trip_id = agreements.trip_id
    AND tc.client_id = get_client_id_for_user()
  )
);

-- Clients can update agreements to sign them (only signature fields)
CREATE POLICY "Clients sign agreements"
ON public.agreements FOR UPDATE
USING (
  status = 'sent' AND (
    EXISTS (
      SELECT 1 FROM trips t
      WHERE t.id = agreements.trip_id
      AND t.client_id = get_client_id_for_user()
    )
    OR
    EXISTS (
      SELECT 1 FROM trip_clients tc
      WHERE tc.trip_id = agreements.trip_id
      AND tc.client_id = get_client_id_for_user()
    )
  )
);
