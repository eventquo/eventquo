
-- Fix profiles policies: restrict to authenticated role only
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
FOR UPDATE TO authenticated
USING ((auth.uid() = id) OR is_admin());

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles
FOR SELECT TO authenticated
USING ((auth.uid() = id) OR is_admin());

-- Fix clients policies: restrict to authenticated role only
DROP POLICY IF EXISTS "Admins manage own org clients" ON public.clients;
CREATE POLICY "Admins manage own org clients" ON public.clients
FOR ALL TO authenticated
USING ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin());

DROP POLICY IF EXISTS "Clients view own record" ON public.clients;
CREATE POLICY "Clients view own record" ON public.clients
FOR SELECT TO authenticated
USING (auth.uid() = user_id);
