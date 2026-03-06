-- Add read_at timestamp for read receipts
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS read_at timestamp with time zone DEFAULT NULL;
ALTER TABLE public.support_messages ADD COLUMN IF NOT EXISTS read_at timestamp with time zone DEFAULT NULL;

-- Backfill: set read_at for already-read messages
UPDATE public.chat_messages SET read_at = created_at WHERE read = true AND read_at IS NULL;
UPDATE public.support_messages SET read_at = created_at WHERE read = true AND read_at IS NULL;