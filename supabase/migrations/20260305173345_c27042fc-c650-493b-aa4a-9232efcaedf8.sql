
CREATE OR REPLACE FUNCTION public.increment_beta_bug_count(tester_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.beta_testers
  SET bug_count = bug_count + 1, last_bug_at = now()
  WHERE id = tester_id;
END;
$$;
