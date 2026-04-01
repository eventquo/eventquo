DROP POLICY "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
FOR UPDATE TO authenticated
USING ((auth.uid() = id) OR is_admin() OR is_super_admin())
WITH CHECK ((auth.uid() = id) OR is_admin() OR is_super_admin());