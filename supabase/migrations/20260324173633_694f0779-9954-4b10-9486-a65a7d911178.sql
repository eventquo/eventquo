
CREATE TRIGGER set_webhook_keys_org_id
  BEFORE INSERT ON public.webhook_keys
  FOR EACH ROW
  EXECUTE FUNCTION public.set_org_id();
