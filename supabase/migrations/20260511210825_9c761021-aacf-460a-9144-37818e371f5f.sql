
CREATE TABLE public.itinerary_label_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#6366f1',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, name)
);

ALTER TABLE public.itinerary_label_groups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org itinerary label groups"
ON public.itinerary_label_groups
FOR ALL TO authenticated
USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

CREATE TRIGGER set_itinerary_label_groups_org_id
BEFORE INSERT ON public.itinerary_label_groups
FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

CREATE TRIGGER update_itinerary_label_groups_updated_at
BEFORE UPDATE ON public.itinerary_label_groups
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.itinerary_labels
ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES public.itinerary_label_groups(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_itinerary_labels_group_id ON public.itinerary_labels(group_id);
