
-- Newsletters module tables

-- 1) newsletter_lists
CREATE TABLE public.newsletter_lists (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  source_type text NOT NULL DEFAULT 'manual', -- manual | tag | filter
  source_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  keep_synced boolean NOT NULL DEFAULT false,
  contact_count integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.newsletter_lists TO authenticated;
GRANT ALL ON public.newsletter_lists TO service_role;
ALTER TABLE public.newsletter_lists ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage org newsletter lists" ON public.newsletter_lists
  FOR ALL TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());
CREATE TRIGGER trg_newsletter_lists_updated
  BEFORE UPDATE ON public.newsletter_lists
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_newsletter_lists_org ON public.newsletter_lists(org_id);

-- 2) newsletter_list_members
CREATE TABLE public.newsletter_list_members (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  list_id uuid NOT NULL REFERENCES public.newsletter_lists(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (list_id, contact_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.newsletter_list_members TO authenticated;
GRANT ALL ON public.newsletter_list_members TO service_role;
ALTER TABLE public.newsletter_list_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage org newsletter list members" ON public.newsletter_list_members
  FOR ALL TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());
CREATE INDEX idx_nlm_list ON public.newsletter_list_members(list_id);
CREATE INDEX idx_nlm_contact ON public.newsletter_list_members(contact_id);

-- Trigger to update contact_count on list
CREATE OR REPLACE FUNCTION public.refresh_newsletter_list_count()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_list uuid;
BEGIN
  v_list := COALESCE(NEW.list_id, OLD.list_id);
  UPDATE public.newsletter_lists
    SET contact_count = (SELECT count(*) FROM public.newsletter_list_members WHERE list_id = v_list),
        updated_at = now()
    WHERE id = v_list;
  RETURN COALESCE(NEW, OLD);
END;
$$;
CREATE TRIGGER trg_nlm_count
  AFTER INSERT OR DELETE ON public.newsletter_list_members
  FOR EACH ROW EXECUTE FUNCTION public.refresh_newsletter_list_count();

-- 3) newsletters
CREATE TABLE public.newsletters (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Untitled newsletter',
  subject text NOT NULL DEFAULT '',
  preview_text text,
  builder_data jsonb,
  html_body text,
  from_name text,
  from_email text,
  reply_to text,
  list_ids uuid[] NOT NULL DEFAULT '{}',
  extra_tag_ids uuid[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft', -- draft | scheduled | sending | sent | paused | failed
  schedule_type text NOT NULL DEFAULT 'now', -- now | once | recurring
  scheduled_at timestamptz,
  timezone text NOT NULL DEFAULT 'UTC',
  recurrence jsonb, -- {freq, interval, byweekday[], bymonthday, endsAt}
  next_run_at timestamptz,
  last_run_at timestamptz,
  last_batch_id uuid REFERENCES public.email_batches(id) ON DELETE SET NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.newsletters TO authenticated;
GRANT ALL ON public.newsletters TO service_role;
ALTER TABLE public.newsletters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage org newsletters" ON public.newsletters
  FOR ALL TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());
CREATE TRIGGER trg_newsletters_updated
  BEFORE UPDATE ON public.newsletters
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_newsletters_org ON public.newsletters(org_id);
CREATE INDEX idx_newsletters_due ON public.newsletters(next_run_at) WHERE status = 'scheduled';

-- 4) newsletter_runs
CREATE TABLE public.newsletter_runs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  newsletter_id uuid NOT NULL REFERENCES public.newsletters(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES public.email_batches(id) ON DELETE SET NULL,
  run_at timestamptz NOT NULL DEFAULT now(),
  recipient_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'sent',
  error_message text
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.newsletter_runs TO authenticated;
GRANT ALL ON public.newsletter_runs TO service_role;
ALTER TABLE public.newsletter_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view org newsletter runs" ON public.newsletter_runs
  FOR ALL TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());
CREATE INDEX idx_newsletter_runs_nl ON public.newsletter_runs(newsletter_id);
