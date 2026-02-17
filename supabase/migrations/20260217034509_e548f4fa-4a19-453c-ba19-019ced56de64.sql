
-- Create itinerary item communications table
CREATE TABLE public.itinerary_item_communications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  item_id UUID NOT NULL REFERENCES public.itinerary_items(id) ON DELETE CASCADE,
  comm_type public.comm_type NOT NULL DEFAULT 'other',
  subject TEXT,
  notes TEXT,
  comm_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  user_id UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.itinerary_item_communications ENABLE ROW LEVEL SECURITY;

-- Admin-only access
CREATE POLICY "Admins manage item comms"
  ON public.itinerary_item_communications
  FOR ALL
  USING (is_admin());
