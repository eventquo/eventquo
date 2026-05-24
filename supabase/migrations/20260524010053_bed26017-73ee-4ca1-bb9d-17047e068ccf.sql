
-- ============ 1. email_folders ============
CREATE TABLE IF NOT EXISTS public.email_folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.connected_email_accounts(id) ON DELETE CASCADE,
  provider_folder_id TEXT NOT NULL,
  name TEXT NOT NULL,
  display_name TEXT,
  parent_id UUID REFERENCES public.email_folders(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'custom',
  unread_count INT NOT NULL DEFAULT 0,
  total_count INT NOT NULL DEFAULT 0,
  attributes JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_system BOOLEAN NOT NULL DEFAULT false,
  color TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (account_id, provider_folder_id)
);

CREATE INDEX IF NOT EXISTS idx_email_folders_account ON public.email_folders(account_id);
CREATE INDEX IF NOT EXISTS idx_email_folders_type ON public.email_folders(account_id, type);

ALTER TABLE public.email_folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role manages email folders"
  ON public.email_folders FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE POLICY "Owner views email folders"
  ON public.email_folders FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.connected_email_accounts a
      WHERE a.id = email_folders.account_id
        AND (
          a.user_id = auth.uid()
          OR (public.is_admin() AND public.user_is_admin_of_org(a.user_id, public.get_user_org_id()))
        )
    )
  );

CREATE TRIGGER trg_email_folders_updated_at
  BEFORE UPDATE ON public.email_folders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ 2. email_message_folders join ============
CREATE TABLE IF NOT EXISTS public.email_message_folders (
  email_id UUID NOT NULL REFERENCES public.emails(id) ON DELETE CASCADE,
  folder_id UUID NOT NULL REFERENCES public.email_folders(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (email_id, folder_id)
);

CREATE INDEX IF NOT EXISTS idx_emf_folder ON public.email_message_folders(folder_id);
CREATE INDEX IF NOT EXISTS idx_emf_email ON public.email_message_folders(email_id);

ALTER TABLE public.email_message_folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role manages message folders"
  ON public.email_message_folders FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE POLICY "Owner views message folders"
  ON public.email_message_folders FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.emails e
      JOIN public.connected_email_accounts a ON a.id = e.account_id
      WHERE e.id = email_message_folders.email_id
        AND (
          a.user_id = auth.uid()
          OR (public.is_admin() AND public.user_is_admin_of_org(a.user_id, public.get_user_org_id()))
        )
    )
  );

-- ============ 3. extend emails table ============
ALTER TABLE public.emails
  ADD COLUMN IF NOT EXISTS is_starred BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_trashed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_draft BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS provider_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sync_version INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_emails_account_state
  ON public.emails(account_id, is_trashed, received_at DESC);

-- ============ 4. extend connected_email_accounts with delta cursor ============
ALTER TABLE public.connected_email_accounts
  ADD COLUMN IF NOT EXISTS delta_cursor TEXT,
  ADD COLUMN IF NOT EXISTS last_folder_sync_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_message_sync_at TIMESTAMPTZ;

-- ============ 5. email_pending_actions ============
CREATE TABLE IF NOT EXISTS public.email_pending_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.connected_email_accounts(id) ON DELETE CASCADE,
  email_id UUID REFERENCES public.emails(id) ON DELETE CASCADE,
  external_message_id TEXT,
  action TEXT NOT NULL, -- mark_read, mark_unread, star, unstar, move, trash, untrash, delete
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, processing, done, failed
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_epa_status ON public.email_pending_actions(status, created_at);
CREATE INDEX IF NOT EXISTS idx_epa_account ON public.email_pending_actions(account_id);

ALTER TABLE public.email_pending_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role manages pending actions"
  ON public.email_pending_actions FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE POLICY "Owner views pending actions"
  ON public.email_pending_actions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.connected_email_accounts a
      WHERE a.id = email_pending_actions.account_id
        AND a.user_id = auth.uid()
    )
  );

-- ============ 6. Realtime ============
ALTER PUBLICATION supabase_realtime ADD TABLE public.email_folders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.email_message_folders;
