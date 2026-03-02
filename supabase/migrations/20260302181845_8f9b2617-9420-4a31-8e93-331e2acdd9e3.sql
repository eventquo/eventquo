
-- Add trip_id to forms so forms can be attached to events
ALTER TABLE public.forms ADD COLUMN trip_id uuid REFERENCES public.trips(id) ON DELETE SET NULL;

-- Index for quick lookup
CREATE INDEX idx_forms_trip_id ON public.forms (trip_id);

-- Allow clients to view forms attached to their events (read-only)
CREATE POLICY "Clients view forms on their events"
ON public.forms
FOR SELECT
USING (
  trip_id IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM trips t WHERE t.id = forms.trip_id AND t.client_id = get_client_id_for_user()
    )
    OR EXISTS (
      SELECT 1 FROM trip_clients tc WHERE tc.trip_id = forms.trip_id AND tc.client_id = get_client_id_for_user()
    )
  )
);
