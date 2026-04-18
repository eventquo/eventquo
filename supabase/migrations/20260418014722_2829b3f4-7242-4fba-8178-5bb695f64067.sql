-- Add columns to email_batches for server-side sending
ALTER TABLE public.email_batches
  ADD COLUMN IF NOT EXISTS body TEXT,
  ADD COLUMN IF NOT EXISTS preview_text TEXT,
  ADD COLUMN IF NOT EXISTS sender_user_id UUID;

-- Helper: top clicked links for a batch
CREATE OR REPLACE FUNCTION public.get_batch_top_links(p_batch_id UUID)
RETURNS TABLE(clicked_url TEXT, click_count BIGINT, unique_recipients BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    ece.clicked_url,
    COUNT(*)::bigint AS click_count,
    COUNT(DISTINCT e.recipient)::bigint AS unique_recipients
  FROM public.email_click_events ece
  JOIN public.emails e ON e.id = ece.email_id
  WHERE e.batch_id = p_batch_id
  GROUP BY ece.clicked_url
  ORDER BY click_count DESC
  LIMIT 50;
$$;