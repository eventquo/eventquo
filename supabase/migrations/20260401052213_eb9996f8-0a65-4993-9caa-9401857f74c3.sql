
CREATE TABLE public.pending_alert_digests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_key TEXT NOT NULL REFERENCES public.alert_actions(key),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  url TEXT DEFAULT '/admin',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.pending_alert_digests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role only" ON public.pending_alert_digests
  FOR ALL USING (false);

CREATE INDEX idx_pending_alert_digests_user ON public.pending_alert_digests(user_id);
