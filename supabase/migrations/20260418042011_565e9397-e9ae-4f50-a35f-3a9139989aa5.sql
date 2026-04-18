-- Write-off allocations: home office (sqft), vehicle (mileage %), and other (% allocations like internet/phone)
CREATE TABLE public.writeoff_settings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,

  -- Home office (sqft method)
  home_enabled BOOLEAN NOT NULL DEFAULT false,
  home_office_sqft NUMERIC,
  home_total_sqft NUMERIC,
  home_rent_monthly NUMERIC DEFAULT 0,
  home_utilities_monthly NUMERIC DEFAULT 0,
  home_insurance_monthly NUMERIC DEFAULT 0,
  home_other_monthly NUMERIC DEFAULT 0,

  -- Vehicle (business-use %)
  vehicle_enabled BOOLEAN NOT NULL DEFAULT false,
  vehicle_business_miles NUMERIC,
  vehicle_total_miles NUMERIC,
  vehicle_gas_monthly NUMERIC DEFAULT 0,
  vehicle_insurance_monthly NUMERIC DEFAULT 0,
  vehicle_maintenance_monthly NUMERIC DEFAULT 0,
  vehicle_payment_monthly NUMERIC DEFAULT 0,

  -- Other (per-line % allocation array stored as JSONB)
  -- [{ label: 'Internet', monthly_cost: 100, business_pct: 80 }, ...]
  other_items JSONB NOT NULL DEFAULT '[]'::jsonb,

  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (org_id)
);

ALTER TABLE public.writeoff_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins manage writeoff settings"
  ON public.writeoff_settings
  FOR ALL
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

CREATE TRIGGER update_writeoff_settings_updated_at
  BEFORE UPDATE ON public.writeoff_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER set_writeoff_settings_org_id
  BEFORE INSERT ON public.writeoff_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();