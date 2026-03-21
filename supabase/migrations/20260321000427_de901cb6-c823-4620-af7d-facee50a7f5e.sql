
-- 1. Change todos.client_id from SET NULL to CASCADE
ALTER TABLE public.todos DROP CONSTRAINT todos_client_id_fkey;
ALTER TABLE public.todos ADD CONSTRAINT todos_client_id_fkey
  FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

-- 2. Add trigger to purge flow_enrollments when a contact is deleted
CREATE OR REPLACE FUNCTION public.cleanup_contact_flow_enrollments()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $$
BEGIN
  DELETE FROM public.flow_enrollments
  WHERE entity_id = OLD.id
    AND entity_type = 'contact';
  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_cleanup_contact_flow_enrollments
  BEFORE DELETE ON public.clients
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_contact_flow_enrollments();
