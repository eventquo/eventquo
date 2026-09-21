CREATE TABLE public.chat_presence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL,
  user_id uuid NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  manual_status text NOT NULL DEFAULT 'available',
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, user_id)
);

CREATE INDEX idx_chat_presence_org_seen ON public.chat_presence (org_id, last_seen_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_presence TO authenticated;
GRANT ALL ON public.chat_presence TO service_role;

ALTER TABLE public.chat_presence ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own presence"
ON public.chat_presence
FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins view org presence"
ON public.chat_presence
FOR SELECT
TO authenticated
USING (org_id = public.get_user_org_id() OR public.has_role(auth.uid(), 'super_admin'::public.app_role));
