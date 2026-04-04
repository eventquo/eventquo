
CREATE TABLE public.shot_list_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium',
  category TEXT NOT NULL DEFAULT 'Other',
  is_completed BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.shot_list_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage shot list items"
  ON public.shot_list_items FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips t
      JOIN public.user_roles ur ON ur.org_id = t.org_id AND ur.user_id = auth.uid() AND ur.role = 'admin'
      WHERE t.id = shot_list_items.trip_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trips t
      JOIN public.user_roles ur ON ur.org_id = t.org_id AND ur.user_id = auth.uid() AND ur.role = 'admin'
      WHERE t.id = shot_list_items.trip_id
    )
  );

CREATE TRIGGER update_shot_list_items_updated_at BEFORE UPDATE ON public.shot_list_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
