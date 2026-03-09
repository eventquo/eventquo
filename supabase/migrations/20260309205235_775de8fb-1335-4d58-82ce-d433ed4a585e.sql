-- Fix heatherjhoskins@gmail.com: remove incorrect client role so setup-account can re-run
DELETE FROM public.user_roles WHERE user_id = 'b231d25d-054a-4698-a5b0-e4c542017ae9' AND role = 'client';

-- Reset beta_testers.user_id so setup-account Step 0 finds them
UPDATE public.beta_testers SET user_id = NULL WHERE email = 'heatherjhoskins@gmail.com';