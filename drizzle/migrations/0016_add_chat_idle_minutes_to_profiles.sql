ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chat_idle_minutes integer DEFAULT 15;
UPDATE public.profiles SET chat_idle_minutes = 15 WHERE chat_idle_minutes IS NULL;