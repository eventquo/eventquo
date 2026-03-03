CREATE POLICY "Clients update own submissions"
ON public.form_submissions
FOR UPDATE
TO authenticated
USING (client_id = get_client_id_for_user())
WITH CHECK (client_id = get_client_id_for_user());