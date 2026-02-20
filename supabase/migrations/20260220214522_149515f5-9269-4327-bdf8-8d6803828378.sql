
CREATE TRIGGER trg_sync_client_user_id
BEFORE INSERT OR UPDATE ON public.clients
FOR EACH ROW
EXECUTE FUNCTION public.sync_client_user_id();
