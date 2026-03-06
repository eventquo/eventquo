-- Remove the overly permissive policy
DROP POLICY "Anyone can count beta testers" ON public.beta_testers;

-- Create a security definer function to safely return the count
CREATE OR REPLACE FUNCTION public.get_active_beta_count()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
  SELECT count(*)::integer FROM public.beta_testers WHERE status = 'active'
$$;