
UPDATE public.clients
SET email_status = 'unverified'
WHERE email_status = 'active'
  AND id IN (
    SELECT e.client_id
    FROM public.emails e
    WHERE e.direction = 'outbound' AND e.client_id IS NOT NULL
    GROUP BY e.client_id
    HAVING COUNT(*) >= 5 AND COALESCE(SUM(e.opens_count), 0) = 0
  );
