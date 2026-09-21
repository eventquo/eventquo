ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS is_chat_guest boolean NOT NULL DEFAULT false;

UPDATE public.clients
SET is_chat_guest = true
WHERE email IS NULL
  AND first_name = 'Website'
  AND last_name = 'Visitor'
  AND client_type = 'lead';

CREATE INDEX IF NOT EXISTS idx_clients_is_chat_guest ON public.clients (org_id) WHERE is_chat_guest;