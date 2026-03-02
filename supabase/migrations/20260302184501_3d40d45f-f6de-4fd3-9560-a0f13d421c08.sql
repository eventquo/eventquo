
-- Drop the dependent policy first, then the column
DROP POLICY IF EXISTS "Clients view forms on their events" ON public.forms;
ALTER TABLE public.forms DROP COLUMN IF EXISTS trip_id;

-- Create junction table
CREATE TABLE public.trip_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  form_id uuid NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(trip_id, form_id)
);

ALTER TABLE public.trip_forms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org trip forms"
ON public.trip_forms FOR ALL
USING (
  (is_admin() AND EXISTS (
    SELECT 1 FROM trips t WHERE t.id = trip_forms.trip_id AND t.org_id = get_user_org_id()
  )) OR is_super_admin()
);

CREATE POLICY "Clients view own trip forms"
ON public.trip_forms FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM trips t WHERE t.id = trip_forms.trip_id AND t.client_id = get_client_id_for_user()
  )
  OR EXISTS (
    SELECT 1 FROM trip_clients tc WHERE tc.trip_id = trip_forms.trip_id AND tc.client_id = get_client_id_for_user()
  )
);

-- Re-create client forms policy using junction table
CREATE POLICY "Clients view forms on their events"
ON public.forms FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM trip_forms tf
    JOIN trips t ON t.id = tf.trip_id
    WHERE tf.form_id = forms.id AND t.client_id = get_client_id_for_user()
  )
  OR EXISTS (
    SELECT 1 FROM trip_forms tf
    JOIN trip_clients tc ON tc.trip_id = tf.trip_id
    WHERE tf.form_id = forms.id AND tc.client_id = get_client_id_for_user()
  )
);

CREATE INDEX idx_trip_forms_trip_id ON public.trip_forms(trip_id);
CREATE INDEX idx_trip_forms_form_id ON public.trip_forms(form_id);
