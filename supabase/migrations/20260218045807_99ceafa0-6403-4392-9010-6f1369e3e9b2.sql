
CREATE OR REPLACE FUNCTION public.sync_client_user_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- If email is set and user_id is null, try to find a matching auth user
  IF NEW.email IS NOT NULL AND NEW.user_id IS NULL THEN
    SELECT id INTO NEW.user_id
    FROM auth.users
    WHERE email = NEW.email
    LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER sync_client_user_id_on_insert
  BEFORE INSERT ON public.clients
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_client_user_id();

CREATE TRIGGER sync_client_user_id_on_update
  BEFORE UPDATE ON public.clients
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_client_user_id();
