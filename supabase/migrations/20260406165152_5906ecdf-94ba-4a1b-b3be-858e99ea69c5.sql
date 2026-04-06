
-- Add location and item_date columns to block_events
ALTER TABLE public.block_events ADD COLUMN IF NOT EXISTS location_name text;
ALTER TABLE public.block_events ADD COLUMN IF NOT EXISTS item_date date;

-- Create block_event_tags junction table for colored tags on line items
CREATE TABLE IF NOT EXISTS public.block_event_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  block_event_id uuid NOT NULL REFERENCES public.block_events(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(block_event_id, tag_id)
);

ALTER TABLE public.block_event_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage block_event_tags" ON public.block_event_tags
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Staff view block_event_tags" ON public.block_event_tags
  FOR SELECT TO authenticated
  USING (public.is_staff());
