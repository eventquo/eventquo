
-- Helper: returns true if current user is a client with access to a trip (via clients.user_id or trip_clients)
CREATE OR REPLACE FUNCTION public.client_has_trip_access(_trip_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trips t
    JOIN public.clients c ON c.id = t.client_id
    WHERE t.id = _trip_id AND c.user_id = (SELECT auth.uid())
  ) OR EXISTS (
    SELECT 1 FROM public.trip_clients tc
    JOIN public.clients c ON c.id = tc.client_id
    WHERE tc.trip_id = _trip_id AND c.user_id = (SELECT auth.uid())
  );
$$;

-- Helper: returns true if current user (client) has access to a given proof_set
CREATE OR REPLACE FUNCTION public.client_has_proof_set_access(_proof_set_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.client_has_trip_access(
    (SELECT trip_id FROM public.proof_sets WHERE id = _proof_set_id)
  );
$$;

-- Helper: returns true if current user (client) has access to a given proof_image
CREATE OR REPLACE FUNCTION public.client_has_proof_image_access(_proof_image_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.client_has_proof_set_access(
    (SELECT proof_set_id FROM public.proof_images WHERE id = _proof_image_id)
  );
$$;

-- Replace slow client RLS policies with fast helper-based ones
DROP POLICY IF EXISTS "Clients view proof sets for their events" ON public.proof_sets;
CREATE POLICY "Clients view proof sets for their events"
ON public.proof_sets
FOR SELECT
USING (public.client_has_trip_access(trip_id));

DROP POLICY IF EXISTS "Clients view proof images for their events" ON public.proof_images;
CREATE POLICY "Clients view proof images for their events"
ON public.proof_images
FOR SELECT
USING (public.client_has_proof_set_access(proof_set_id));

DROP POLICY IF EXISTS "Clients can approve proof images" ON public.proof_images;
CREATE POLICY "Clients can approve proof images"
ON public.proof_images
FOR UPDATE
USING (public.client_has_proof_set_access(proof_set_id));

DROP POLICY IF EXISTS "Clients can view and create comments on their proofs" ON public.proof_comments;
CREATE POLICY "Clients can view and create comments on their proofs"
ON public.proof_comments
FOR SELECT
USING (public.client_has_proof_image_access(proof_image_id));

DROP POLICY IF EXISTS "Clients can insert comments on their proofs" ON public.proof_comments;
CREATE POLICY "Clients can insert comments on their proofs"
ON public.proof_comments
FOR INSERT
WITH CHECK (public.client_has_proof_image_access(proof_image_id));
