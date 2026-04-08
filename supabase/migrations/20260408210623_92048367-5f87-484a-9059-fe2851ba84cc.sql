CREATE POLICY "Staff can update own staff profile"
ON public.staff_profiles
FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());