
-- Create trip_files table for file uploads on trips
CREATE TABLE public.trip_files (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size INTEGER,
  uploaded_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.trip_files ENABLE ROW LEVEL SECURITY;

-- Admin full access
CREATE POLICY "Admins manage trip files"
  ON public.trip_files
  FOR ALL
  USING (is_admin());

-- Clients can view files for their own trips
CREATE POLICY "Clients view own trip files"
  ON public.trip_files
  FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM trips
    WHERE trips.id = trip_files.trip_id
    AND trips.client_id = get_client_id_for_user()
  ));
