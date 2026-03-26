
-- Itinerary templates: stores reusable day planner templates
CREATE TABLE public.itinerary_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  template_data JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.itinerary_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage itinerary templates"
ON public.itinerary_templates
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin') AND org_id = public.get_user_org_id())
WITH CHECK (public.has_role(auth.uid(), 'admin') AND org_id = public.get_user_org_id());

-- Add file attachment columns to block_events
ALTER TABLE public.block_events
ADD COLUMN IF NOT EXISTS file_url TEXT,
ADD COLUMN IF NOT EXISTS file_name TEXT;
