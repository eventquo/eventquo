-- Map a clicked link in an email to a tag that should be applied to the contact
CREATE TABLE public.email_link_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_id uuid NOT NULL REFERENCES public.emails(id) ON DELETE CASCADE,
  url text NOT NULL,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_email_link_tags_email_url ON public.email_link_tags(email_id, url);
CREATE INDEX idx_email_link_tags_tag ON public.email_link_tags(tag_id);

ALTER TABLE public.email_link_tags ENABLE ROW LEVEL SECURITY;

-- Owners of the email can view their link/tag mappings
CREATE POLICY "Users view their email link tags"
ON public.email_link_tags FOR SELECT
USING (EXISTS (
  SELECT 1 FROM public.emails e
  WHERE e.id = email_link_tags.email_id AND e.user_id = auth.uid()
));

-- Insert allowed for the email owner (the send pipeline writes via service role anyway)
CREATE POLICY "Users insert their email link tags"
ON public.email_link_tags FOR INSERT
WITH CHECK (EXISTS (
  SELECT 1 FROM public.emails e
  WHERE e.id = email_link_tags.email_id AND e.user_id = auth.uid()
));

CREATE POLICY "Users delete their email link tags"
ON public.email_link_tags FOR DELETE
USING (EXISTS (
  SELECT 1 FROM public.emails e
  WHERE e.id = email_link_tags.email_id AND e.user_id = auth.uid()
));