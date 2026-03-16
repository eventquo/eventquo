
CREATE TABLE public.email_click_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_id uuid REFERENCES public.emails(id) ON DELETE CASCADE NOT NULL,
  clicked_url text NOT NULL,
  clicked_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_click_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view their own email clicks"
  ON public.email_click_events
  FOR SELECT
  TO authenticated
  USING (
    email_id IN (SELECT id FROM public.emails WHERE user_id = auth.uid())
  );

CREATE INDEX idx_email_click_events_email_id ON public.email_click_events(email_id);
