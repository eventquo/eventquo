
-- Custom field definitions
CREATE TABLE public.custom_fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('contact', 'vendor', 'event')),
  field_name TEXT NOT NULL,
  field_type TEXT NOT NULL CHECK (field_type IN ('text', 'textarea', 'number', 'currency', 'date', 'datetime', 'select', 'multiselect')),
  field_options JSONB DEFAULT '[]'::jsonb,
  is_required BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Custom field values
CREATE TABLE public.custom_field_values (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  custom_field_id UUID NOT NULL REFERENCES public.custom_fields(id) ON DELETE CASCADE,
  entity_id UUID NOT NULL,
  value TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (custom_field_id, entity_id)
);

-- Indexes
CREATE INDEX idx_custom_fields_org_entity ON public.custom_fields(org_id, entity_type);
CREATE INDEX idx_custom_field_values_entity ON public.custom_field_values(entity_id);
CREATE INDEX idx_custom_field_values_field ON public.custom_field_values(custom_field_id);

-- Updated_at triggers
CREATE TRIGGER set_custom_fields_updated_at
  BEFORE UPDATE ON public.custom_fields
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER set_custom_field_values_updated_at
  BEFORE UPDATE ON public.custom_field_values
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-set org_id trigger
CREATE TRIGGER set_custom_fields_org_id
  BEFORE INSERT ON public.custom_fields
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

-- RLS
ALTER TABLE public.custom_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_field_values ENABLE ROW LEVEL SECURITY;

-- custom_fields policies: admin can CRUD their org's fields
CREATE POLICY "Admins can manage custom fields"
  ON public.custom_fields FOR ALL TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Super admins can view all
CREATE POLICY "Super admins can view all custom fields"
  ON public.custom_fields FOR SELECT TO authenticated
  USING (public.is_super_admin());

-- custom_field_values policies: admin can CRUD values for fields in their org
CREATE POLICY "Admins can manage custom field values"
  ON public.custom_field_values FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.custom_fields cf
      WHERE cf.id = custom_field_values.custom_field_id
      AND cf.org_id = public.get_user_org_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.custom_fields cf
      WHERE cf.id = custom_field_values.custom_field_id
      AND cf.org_id = public.get_user_org_id()
    )
  );

-- Staff can view custom field values
CREATE POLICY "Staff can view custom field values"
  ON public.custom_field_values FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.custom_fields cf
      WHERE cf.id = custom_field_values.custom_field_id
      AND cf.org_id = public.get_staff_org_id()
    )
  );
