INSERT INTO public.org_modules (org_id, module_key, enabled)
SELECT id, 'newsletters', true FROM public.organizations
ON CONFLICT (org_id, module_key) DO UPDATE SET enabled = true;