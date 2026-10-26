-- Tracks trial-login alerts so we only email once per org per 12 hours.
CREATE TABLE IF NOT EXISTS public.trial_login_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  user_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS trial_login_alerts_org_created_idx
  ON public.trial_login_alerts (org_id, created_at DESC);

ALTER TABLE public.trial_login_alerts ENABLE ROW LEVEL SECURITY;

-- Service role only; no client-facing access needed.
GRANT SELECT, INSERT ON public.trial_login_alerts TO service_role;
