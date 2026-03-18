
-- Proof Sets (a collection of proof images, linked to an event)
CREATE TABLE public.proof_sets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'in_review',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Proof Images (individual pages/images within a set)
CREATE TABLE public.proof_images (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  proof_set_id UUID NOT NULL REFERENCES public.proof_sets(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  approved_at TIMESTAMPTZ,
  approved_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Proof Comments (per-image commenting)
CREATE TABLE public.proof_comments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  proof_image_id UUID NOT NULL REFERENCES public.proof_images(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  sender_role TEXT NOT NULL DEFAULT 'admin',
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_proof_sets_trip ON public.proof_sets(trip_id);
CREATE INDEX idx_proof_sets_org ON public.proof_sets(org_id);
CREATE INDEX idx_proof_images_set ON public.proof_images(proof_set_id);
CREATE INDEX idx_proof_comments_image ON public.proof_comments(proof_image_id);

-- Updated_at triggers
CREATE TRIGGER update_proof_sets_updated_at BEFORE UPDATE ON public.proof_sets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Enable RLS
ALTER TABLE public.proof_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proof_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proof_comments ENABLE ROW LEVEL SECURITY;

-- RLS: proof_sets
CREATE POLICY "Admins manage own org proof sets" ON public.proof_sets
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Clients view proof sets for their events" ON public.proof_sets
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips t
      JOIN public.clients c ON c.id = t.client_id
      WHERE t.id = proof_sets.trip_id AND c.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.trip_clients tc
      JOIN public.clients c ON c.id = tc.client_id
      WHERE tc.trip_id = proof_sets.trip_id AND c.user_id = auth.uid()
    )
  );

-- RLS: proof_images
CREATE POLICY "Admins manage own org proof images" ON public.proof_images
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Clients view proof images for their events" ON public.proof_images
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.proof_sets ps
      JOIN public.trips t ON t.id = ps.trip_id
      JOIN public.clients c ON c.id = t.client_id
      WHERE ps.id = proof_images.proof_set_id AND c.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.proof_sets ps
      JOIN public.trip_clients tc ON tc.trip_id = ps.trip_id
      JOIN public.clients c ON c.id = tc.client_id
      WHERE ps.id = proof_images.proof_set_id AND c.user_id = auth.uid()
    )
  );

CREATE POLICY "Clients can approve proof images" ON public.proof_images
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.proof_sets ps
      JOIN public.trips t ON t.id = ps.trip_id
      JOIN public.clients c ON c.id = t.client_id
      WHERE ps.id = proof_images.proof_set_id AND c.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.proof_sets ps
      JOIN public.trip_clients tc ON tc.trip_id = ps.trip_id
      JOIN public.clients c ON c.id = tc.client_id
      WHERE ps.id = proof_images.proof_set_id AND c.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.proof_sets ps
      JOIN public.trips t ON t.id = ps.trip_id
      JOIN public.clients c ON c.id = t.client_id
      WHERE ps.id = proof_images.proof_set_id AND c.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.proof_sets ps
      JOIN public.trip_clients tc ON tc.trip_id = ps.trip_id
      JOIN public.clients c ON c.id = tc.client_id
      WHERE ps.id = proof_images.proof_set_id AND c.user_id = auth.uid()
    )
  );

-- RLS: proof_comments
CREATE POLICY "Admins manage own org proof comments" ON public.proof_comments
  FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE POLICY "Clients can view and create comments on their proofs" ON public.proof_comments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.proof_images pi
      JOIN public.proof_sets ps ON ps.id = pi.proof_set_id
      JOIN public.trips t ON t.id = ps.trip_id
      JOIN public.clients c ON c.id = t.client_id
      WHERE pi.id = proof_comments.proof_image_id AND c.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.proof_images pi
      JOIN public.proof_sets ps ON ps.id = pi.proof_set_id
      JOIN public.trip_clients tc ON tc.trip_id = ps.trip_id
      JOIN public.clients c ON c.id = tc.client_id
      WHERE pi.id = proof_comments.proof_image_id AND c.user_id = auth.uid()
    )
  );

CREATE POLICY "Clients can insert comments on their proofs" ON public.proof_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid() AND (
      EXISTS (
        SELECT 1 FROM public.proof_images pi
        JOIN public.proof_sets ps ON ps.id = pi.proof_set_id
        JOIN public.trips t ON t.id = ps.trip_id
        JOIN public.clients c ON c.id = t.client_id
        WHERE pi.id = proof_comments.proof_image_id AND c.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.proof_images pi
        JOIN public.proof_sets ps ON ps.id = pi.proof_set_id
        JOIN public.trip_clients tc ON tc.trip_id = ps.trip_id
        JOIN public.clients c ON c.id = tc.client_id
        WHERE pi.id = proof_comments.proof_image_id AND c.user_id = auth.uid()
      )
    )
  );

-- Storage bucket for proof files
INSERT INTO storage.buckets (id, name, public) VALUES ('proof-files', 'proof-files', true);

-- Storage RLS for proof-files bucket
CREATE POLICY "Admins can upload proof files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'proof-files' AND public.is_admin());

CREATE POLICY "Anyone can view proof files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'proof-files');

CREATE POLICY "Admins can delete proof files" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'proof-files' AND public.is_admin());

-- Enable realtime for proof_comments for live chat
ALTER PUBLICATION supabase_realtime ADD TABLE public.proof_comments;

-- Super admin access
CREATE POLICY "Super admins full access proof_sets" ON public.proof_sets
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Super admins full access proof_images" ON public.proof_images
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Super admins full access proof_comments" ON public.proof_comments
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());
