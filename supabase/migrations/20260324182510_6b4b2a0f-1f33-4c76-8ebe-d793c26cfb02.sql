
-- Step 1: Drop the trigger that depends on the client_type column
DROP TRIGGER IF EXISTS on_client_type_changed_trigger_flows ON public.clients;

-- Step 2: Convert client_type from enum to text
ALTER TABLE public.clients ALTER COLUMN client_type TYPE text USING client_type::text;
ALTER TABLE public.clients ALTER COLUMN client_type SET DEFAULT 'lead';

-- Step 3: Drop the old enum type
DROP TYPE IF EXISTS public.client_type;

-- Step 4: Recreate the trigger
CREATE TRIGGER on_client_type_changed_trigger_flows
  AFTER UPDATE OF client_type ON public.clients
  FOR EACH ROW
  WHEN (old.client_type IS DISTINCT FROM new.client_type)
  EXECUTE FUNCTION trigger_flow_processing();

-- Step 5: Add pipeline columns that later migrations need
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS pipeline_stage_id uuid;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS pipeline_stage_dates jsonb DEFAULT '{}'::jsonb;
