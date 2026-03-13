
-- Email tags junction table
CREATE TABLE public.email_tags (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  email_id uuid NOT NULL REFERENCES public.emails(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (email_id, tag_id)
);

ALTER TABLE public.email_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own email tags"
  ON public.email_tags FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.emails e WHERE e.id = email_tags.email_id AND e.user_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.emails e WHERE e.id = email_tags.email_id AND e.user_id = auth.uid())
  );

CREATE INDEX idx_email_tags_email_id ON public.email_tags(email_id);
CREATE INDEX idx_email_tags_tag_id ON public.email_tags(tag_id);
