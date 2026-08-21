
-- Xero connection (tokens: service-role only)
CREATE TABLE public.org_xero_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL UNIQUE,
  tenant_id text,
  tenant_name text,
  base_currency text,
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  available_tenants jsonb NOT NULL DEFAULT '[]'::jsonb,
  sync_mode text NOT NULL DEFAULT 'approval',
  push_expenses boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'connected',
  last_error text,
  last_sync_at timestamptz,
  last_pull_cursor timestamptz,
  connected_by uuid,
  connected_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.org_xero_connections TO service_role;
ALTER TABLE public.org_xero_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "xero_conn_service_only" ON public.org_xero_connections FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE TRIGGER trg_org_xero_connections_updated BEFORE UPDATE ON public.org_xero_connections FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Safe status accessor for admins (no tokens)
CREATE OR REPLACE FUNCTION public.get_xero_connection_status(_org_id uuid)
RETURNS TABLE(connected boolean, tenant_id text, tenant_name text, base_currency text, available_tenants jsonb, sync_mode text, push_expenses boolean, status text, last_error text, last_sync_at timestamptz, connected_email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT true, c.tenant_id, c.tenant_name, c.base_currency, c.available_tenants, c.sync_mode, c.push_expenses, c.status, c.last_error, c.last_sync_at, c.connected_email
  FROM public.org_xero_connections c
  WHERE c.org_id = _org_id
    AND (public.user_is_admin_of_org(auth.uid(), _org_id) OR public.is_super_admin());
$$;
GRANT EXECUTE ON FUNCTION public.get_xero_connection_status(uuid) TO authenticated;

-- Account / tax mappings
CREATE TABLE public.org_xero_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  mapping_type text NOT NULL,
  local_id text NOT NULL,
  local_label text,
  xero_value text NOT NULL,
  xero_label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, mapping_type, local_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_xero_mappings TO authenticated;
GRANT ALL ON public.org_xero_mappings TO service_role;
ALTER TABLE public.org_xero_mappings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "xero_mappings_admin" ON public.org_xero_mappings FOR ALL TO authenticated
  USING (public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin())
  WITH CHECK (public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin());
CREATE TRIGGER trg_org_xero_mappings_updated BEFORE UPDATE ON public.org_xero_mappings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Cached Xero reference data (accounts + tax rates)
CREATE TABLE public.org_xero_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  kind text NOT NULL,
  code text,
  name text NOT NULL,
  account_type text,
  tax_type text,
  rate numeric,
  xero_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, kind, name, code)
);
GRANT SELECT ON public.org_xero_accounts TO authenticated;
GRANT ALL ON public.org_xero_accounts TO service_role;
ALTER TABLE public.org_xero_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "xero_accounts_admin_read" ON public.org_xero_accounts FOR SELECT TO authenticated
  USING (public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin());

-- Sync log
CREATE TABLE public.xero_sync_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  direction text NOT NULL,
  status text NOT NULL,
  xero_id text,
  message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_xero_sync_log_org_created ON public.xero_sync_log (org_id, created_at DESC);
GRANT SELECT ON public.xero_sync_log TO authenticated;
GRANT ALL ON public.xero_sync_log TO service_role;
ALTER TABLE public.xero_sync_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "xero_sync_log_admin_read" ON public.xero_sync_log FOR SELECT TO authenticated
  USING (public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin());

-- Approval queue / retry queue
CREATE TABLE public.xero_pending_syncs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  action text NOT NULL DEFAULT 'upsert',
  summary text,
  amount numeric,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  approved_by uuid,
  approved_at timestamptz,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, entity_type, entity_id, status)
);
CREATE INDEX idx_xero_pending_org_status ON public.xero_pending_syncs (org_id, status);
GRANT SELECT, UPDATE ON public.xero_pending_syncs TO authenticated;
GRANT ALL ON public.xero_pending_syncs TO service_role;
ALTER TABLE public.xero_pending_syncs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "xero_pending_admin_read" ON public.xero_pending_syncs FOR SELECT TO authenticated
  USING (public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin());
CREATE POLICY "xero_pending_admin_update" ON public.xero_pending_syncs FOR UPDATE TO authenticated
  USING (public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin())
  WITH CHECK (public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin());
CREATE TRIGGER trg_xero_pending_updated BEFORE UPDATE ON public.xero_pending_syncs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Cross references on existing records
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS xero_invoice_id text, ADD COLUMN IF NOT EXISTS xero_invoice_number text, ADD COLUMN IF NOT EXISTS xero_payment_id text, ADD COLUMN IF NOT EXISTS xero_synced_at timestamptz;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS xero_contact_id text;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS xero_id text, ADD COLUMN IF NOT EXISTS xero_source text;
CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_org_xero_id ON public.expenses (org_id, xero_id) WHERE xero_id IS NOT NULL;
