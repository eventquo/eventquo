
CREATE TABLE public.itinerary_labels (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#6366f1',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.itinerary_labels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their org itinerary labels"
  ON public.itinerary_labels
  FOR ALL
  TO authenticated
  USING (org_id IN (SELECT org_id FROM public.profiles WHERE id = auth.uid()))
  WITH CHECK (org_id IN (SELECT org_id FROM public.profiles WHERE id = auth.uid()));

-- Migrate existing block_event_tags data to use itinerary_labels instead of tags
-- First, create itinerary_labels from existing tags used in block_event_tags
INSERT INTO public.itinerary_labels (org_id, name, color)
SELECT DISTINCT t.org_id, t.name, t.color
FROM public.tags t
INNER JOIN public.block_event_tags bet ON bet.tag_id = t.id
WHERE t.org_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- Add label_id column to block_event_tags
ALTER TABLE public.block_event_tags ADD COLUMN label_id UUID REFERENCES public.itinerary_labels(id) ON DELETE CASCADE;

-- Populate label_id from matching itinerary_labels
UPDATE public.block_event_tags bet
SET label_id = il.id
FROM public.tags t, public.itinerary_labels il
WHERE bet.tag_id = t.id
  AND il.name = t.name
  AND il.org_id = t.org_id;
