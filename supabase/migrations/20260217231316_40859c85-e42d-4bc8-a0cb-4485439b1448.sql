
-- Chat messages table: one thread per client
CREATE TABLE public.chat_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('client', 'admin')),
  content text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Admins can do everything
CREATE POLICY "Admins manage chat messages"
  ON public.chat_messages FOR ALL
  USING (is_admin());

-- Clients can view their own messages
CREATE POLICY "Clients view own chat messages"
  ON public.chat_messages FOR SELECT
  USING (client_id = get_client_id_for_user());

-- Clients can insert their own messages (as client role)
CREATE POLICY "Clients send chat messages"
  ON public.chat_messages FOR INSERT
  WITH CHECK (client_id = get_client_id_for_user() AND sender_role = 'client');

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
