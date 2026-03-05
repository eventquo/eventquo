
CREATE TABLE public.user_card_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  page text NOT NULL,
  hidden_cards jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(user_id, page)
);

ALTER TABLE public.user_card_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own card preferences"
ON public.user_card_preferences
FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());
