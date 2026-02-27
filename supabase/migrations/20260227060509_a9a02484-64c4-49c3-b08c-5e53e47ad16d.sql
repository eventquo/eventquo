
-- Auto-set org_id on insert for multi-tenant tables
CREATE OR REPLACE FUNCTION public.set_org_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.org_id IS NULL THEN
    NEW.org_id := get_user_org_id();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_clients_org_id BEFORE INSERT ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

CREATE TRIGGER set_vendors_org_id BEFORE INSERT ON public.vendors
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

CREATE TRIGGER set_trips_org_id BEFORE INSERT ON public.trips
  FOR EACH ROW EXECUTE FUNCTION public.set_org_id();
