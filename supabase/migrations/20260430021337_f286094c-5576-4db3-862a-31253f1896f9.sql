-- TV Goal Boards
CREATE TABLE public.tv_goal_boards (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL,
  name TEXT NOT NULL,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.tv_goal_boards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins manage boards"
ON public.tv_goal_boards FOR ALL TO authenticated
USING (public.is_admin() AND org_id = public.get_user_org_id())
WITH CHECK (public.is_admin() AND org_id = public.get_user_org_id());

CREATE INDEX idx_tv_goal_boards_org ON public.tv_goal_boards(org_id);

CREATE TRIGGER trg_tv_goal_boards_updated
BEFORE UPDATE ON public.tv_goal_boards
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- TV Goals
CREATE TABLE public.tv_goals (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  board_id UUID NOT NULL REFERENCES public.tv_goal_boards(id) ON DELETE CASCADE,
  org_id UUID NOT NULL,
  name TEXT NOT NULL,
  saved_filter_id UUID REFERENCES public.saved_filters(id) ON DELETE SET NULL,
  target INTEGER NOT NULL DEFAULT 1,
  period TEXT NOT NULL DEFAULT 'weekly',
  custom_from DATE,
  custom_to DATE,
  color_theme TEXT NOT NULL DEFAULT 'primary',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT tv_goals_period_chk CHECK (period IN ('daily','weekly','monthly','custom'))
);

ALTER TABLE public.tv_goals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins manage goals"
ON public.tv_goals FOR ALL TO authenticated
USING (public.is_admin() AND org_id = public.get_user_org_id())
WITH CHECK (public.is_admin() AND org_id = public.get_user_org_id());

CREATE INDEX idx_tv_goals_board ON public.tv_goals(board_id);
CREATE INDEX idx_tv_goals_org ON public.tv_goals(org_id);

CREATE TRIGGER trg_tv_goals_updated
BEFORE UPDATE ON public.tv_goals
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- TV Devices
CREATE TABLE public.tv_devices (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID,
  board_id UUID REFERENCES public.tv_goal_boards(id) ON DELETE SET NULL,
  name TEXT,
  device_token_hash TEXT,
  pairing_code TEXT,
  pairing_expires_at TIMESTAMPTZ,
  paired_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.tv_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins manage devices"
ON public.tv_devices FOR ALL TO authenticated
USING (public.is_admin() AND org_id = public.get_user_org_id())
WITH CHECK (public.is_admin() AND org_id = public.get_user_org_id());

CREATE INDEX idx_tv_devices_org ON public.tv_devices(org_id);
CREATE INDEX idx_tv_devices_pairing_code ON public.tv_devices(pairing_code) WHERE pairing_code IS NOT NULL;
CREATE INDEX idx_tv_devices_token_hash ON public.tv_devices(device_token_hash) WHERE device_token_hash IS NOT NULL;

CREATE TRIGGER trg_tv_devices_updated
BEFORE UPDATE ON public.tv_devices
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();