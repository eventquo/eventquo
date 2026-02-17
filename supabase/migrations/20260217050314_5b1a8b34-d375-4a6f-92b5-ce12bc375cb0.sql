
-- Create note type enum
CREATE TYPE public.item_note_type AS ENUM ('important', 'update', 'general');

-- Create itinerary item notes table
CREATE TABLE public.itinerary_item_notes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  item_id UUID NOT NULL REFERENCES public.itinerary_items(id) ON DELETE CASCADE,
  note_type public.item_note_type NOT NULL DEFAULT 'general',
  content TEXT NOT NULL,
  file_url TEXT,
  file_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  user_id UUID NOT NULL
);

-- Enable RLS
ALTER TABLE public.itinerary_item_notes ENABLE ROW LEVEL SECURITY;

-- Admin can manage all notes
CREATE POLICY "Admins manage item notes"
  ON public.itinerary_item_notes FOR ALL
  USING (is_admin());

-- Clients can view notes on their own itinerary items
CREATE POLICY "Clients view own item notes"
  ON public.itinerary_item_notes FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM itinerary_items ii
      JOIN trips t ON t.id = ii.trip_id
      WHERE ii.id = itinerary_item_notes.item_id
      AND t.client_id = get_client_id_for_user()
    )
  );

-- Create storage bucket for itinerary note files
INSERT INTO storage.buckets (id, name, public) VALUES ('itinerary-files', 'itinerary-files', true);

-- Storage policies for itinerary files
CREATE POLICY "Admins can upload itinerary files"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'itinerary-files' AND (SELECT is_admin()));

CREATE POLICY "Anyone can view itinerary files"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'itinerary-files');

CREATE POLICY "Admins can delete itinerary files"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'itinerary-files' AND (SELECT is_admin()));
