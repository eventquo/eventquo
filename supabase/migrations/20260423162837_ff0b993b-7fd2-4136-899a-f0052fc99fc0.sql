ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email_signature text;

UPDATE public.profiles p
SET email_signature = o.email_signature
FROM public.user_roles ur
JOIN public.organizations o ON o.id = ur.org_id
WHERE ur.user_id = p.id
  AND ur.role IN ('admin', 'staff')
  AND p.email_signature IS NULL
  AND o.email_signature IS NOT NULL
  AND length(trim(o.email_signature)) > 0;