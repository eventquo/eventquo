
CREATE TABLE public.client_comments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.client_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage client comments"
  ON public.client_comments FOR ALL
  USING (public.is_admin());

CREATE INDEX idx_client_comments_client_id ON public.client_comments(client_id);
