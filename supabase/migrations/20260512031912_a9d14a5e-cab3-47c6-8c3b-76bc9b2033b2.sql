ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS active_org_id uuid NULL;

CREATE OR REPLACE FUNCTION public.get_user_org_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(
    (
      SELECT p.active_org_id
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.active_org_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.user_roles ur
          WHERE ur.user_id = auth.uid()
            AND ur.role = 'admin'
            AND ur.org_id = p.active_org_id
        )
    ),
    (
      SELECT org_id FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'admin'
      LIMIT 1
    )
  )
$function$;

CREATE OR REPLACE FUNCTION public.set_active_org_id(_org_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF _org_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'admin'
      AND org_id = _org_id
  ) THEN
    RAISE EXCEPTION 'Not an admin of that organization';
  END IF;

  UPDATE public.profiles
  SET active_org_id = _org_id, updated_at = now()
  WHERE id = auth.uid();
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_user_admin_orgs()
 RETURNS TABLE(org_id uuid, name text, slug text, logo_url text, brand_color text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT o.id AS org_id, o.name, o.slug, o.logo_url, o.brand_color
  FROM public.user_roles ur
  JOIN public.organizations o ON o.id = ur.org_id
  WHERE ur.user_id = auth.uid()
    AND ur.role = 'admin'
  ORDER BY o.name ASC;
$function$;