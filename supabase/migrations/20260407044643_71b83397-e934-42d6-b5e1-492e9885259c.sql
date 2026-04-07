
CREATE TABLE public.org_taxes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Tax',
  rate numeric NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.org_taxes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own org taxes"
  ON public.org_taxes
  FOR ALL
  TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE TRIGGER update_org_taxes_updated_at
  BEFORE UPDATE ON public.org_taxes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
