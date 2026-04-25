CREATE OR REPLACE FUNCTION public.claim_batch_recipients(
  p_batch_id uuid,
  p_limit integer
)
RETURNS TABLE (id uuid)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.email_batch_recipients r
  SET status = 'sending',
      updated_at = now()
  WHERE r.id IN (
    SELECT id
    FROM public.email_batch_recipients
    WHERE batch_id = p_batch_id
      AND status = 'pending'
    ORDER BY sort_order ASC
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  RETURNING r.id;
$$;

-- Reclaim any rows that may have been left in 'sending' by a previous
-- invocation that crashed mid-flight before this fix existed.
UPDATE public.email_batch_recipients
SET status = 'pending'
WHERE status = 'sending';