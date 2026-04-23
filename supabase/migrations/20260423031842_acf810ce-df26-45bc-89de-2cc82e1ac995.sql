-- Migration runs table
CREATE TABLE public.migration_runs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  source TEXT NOT NULL DEFAULT 'other',
  status TEXT NOT NULL DEFAULT 'active',
  connection_token UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  total_scraped INTEGER NOT NULL DEFAULT 0,
  total_imported INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_migration_runs_org_id ON public.migration_runs(org_id);
CREATE INDEX idx_migration_runs_token ON public.migration_runs(connection_token);
CREATE INDEX idx_migration_runs_status ON public.migration_runs(status);

ALTER TABLE public.migration_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage their org migration runs"
ON public.migration_runs FOR ALL
USING ((public.is_admin() AND org_id = public.get_user_org_id()) OR public.is_super_admin())
WITH CHECK ((public.is_admin() AND org_id = public.get_user_org_id()) OR public.is_super_admin());

CREATE TRIGGER update_migration_runs_updated_at
BEFORE UPDATE ON public.migration_runs
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Migration items table
CREATE TABLE public.migration_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  run_id UUID NOT NULL REFERENCES public.migration_runs(id) ON DELETE CASCADE,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  mapped_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'mapped',
  target_id UUID,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_migration_items_run_id ON public.migration_items(run_id);
CREATE INDEX idx_migration_items_run_status ON public.migration_items(run_id, status);
CREATE INDEX idx_migration_items_org_id ON public.migration_items(org_id);
CREATE INDEX idx_migration_items_entity_type ON public.migration_items(entity_type);

ALTER TABLE public.migration_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage their org migration items"
ON public.migration_items FOR ALL
USING ((public.is_admin() AND org_id = public.get_user_org_id()) OR public.is_super_admin())
WITH CHECK ((public.is_admin() AND org_id = public.get_user_org_id()) OR public.is_super_admin());

CREATE TRIGGER update_migration_items_updated_at
BEFORE UPDATE ON public.migration_items
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.migration_runs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.migration_items;
ALTER TABLE public.migration_runs REPLICA IDENTITY FULL;
ALTER TABLE public.migration_items REPLICA IDENTITY FULL;