
DROP TRIGGER IF EXISTS on_client_type_changed_trigger_flows ON public.clients;

ALTER TABLE public.clients ALTER COLUMN client_type TYPE text USING client_type::text;
ALTER TABLE public.clients ALTER COLUMN client_type SET DEFAULT 'lead';

DROP TYPE IF EXISTS public.client_type;

CREATE TRIGGER on_client_type_changed_trigger_flows
  AFTER UPDATE OF client_type ON public.clients
  FOR EACH ROW
  WHEN (old.client_type IS DISTINCT FROM new.client_type)
  EXECUTE FUNCTION trigger_flow_processing();
