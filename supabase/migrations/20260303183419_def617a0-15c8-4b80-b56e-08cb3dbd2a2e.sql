CREATE POLICY "Clients view own submissions"
ON public.form_submissions
FOR SELECT
TO authenticated
USING (client_id = get_client_id_for_user());