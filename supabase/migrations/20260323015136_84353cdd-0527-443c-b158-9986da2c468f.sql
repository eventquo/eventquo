-- Create profile for the user
INSERT INTO public.profiles (id, full_name, email)
VALUES ('547a2d39-c0aa-4758-8240-61a0002cc1d6', '', 'contact@kissweddingsandevents.ca')
ON CONFLICT (id) DO NOTHING;

-- Create organization
INSERT INTO public.organizations (id, name, owner_id, slug, plan)
VALUES (
  gen_random_uuid(),
  'Kiss Weddings and Events',
  '547a2d39-c0aa-4758-8240-61a0002cc1d6',
  'kiss-weddings-' || substr(gen_random_uuid()::text, 1, 4),
  'trial'
);

-- Assign admin role
INSERT INTO public.user_roles (user_id, role, org_id)
SELECT '547a2d39-c0aa-4758-8240-61a0002cc1d6', 'admin', id
FROM public.organizations
WHERE owner_id = '547a2d39-c0aa-4758-8240-61a0002cc1d6'
LIMIT 1;