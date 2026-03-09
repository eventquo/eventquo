
INSERT INTO public.profiles (id, full_name, email)
SELECT au.id, COALESCE(au.raw_user_meta_data->>'full_name', ''), au.email
FROM auth.users au
LEFT JOIN public.profiles p ON p.id = au.id
WHERE p.id IS NULL;
