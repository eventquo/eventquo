-- Add action_type to todos so UI knows how to render the completion action
ALTER TABLE public.todos ADD COLUMN IF NOT EXISTS action_type text DEFAULT 'todo';
-- Store email/sms subject and body for copy+mailto or copy+sms actions
ALTER TABLE public.todos ADD COLUMN IF NOT EXISTS action_subject text;
ALTER TABLE public.todos ADD COLUMN IF NOT EXISTS action_body text;
-- Store recipient email for email actions
ALTER TABLE public.todos ADD COLUMN IF NOT EXISTS action_recipient text;