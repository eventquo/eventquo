DROP POLICY IF EXISTS "Authenticated users can read system email definitions" ON public.system_email_definitions;
CREATE POLICY "Admins can read system email definitions" ON public.system_email_definitions
  FOR SELECT TO authenticated USING (public.is_admin() OR public.is_super_admin());

DROP POLICY IF EXISTS "Anyone can read beta settings" ON public.beta_settings;

DROP POLICY IF EXISTS "Anyone authenticated can read alert actions" ON public.alert_actions;
CREATE POLICY "Team members can read alert actions" ON public.alert_actions
  FOR SELECT TO authenticated USING (public.is_admin() OR public.is_staff() OR public.is_super_admin());

DROP POLICY IF EXISTS "support_sla authenticated read" ON public.support_sla_policies;
CREATE POLICY "support_sla reps read" ON public.support_sla_policies
  FOR SELECT TO authenticated USING (public.is_super_admin() OR public.support_is_rep(auth.uid()));

DROP POLICY IF EXISTS "support_reps authenticated read" ON public.support_reps;
CREATE POLICY "support_reps reps read" ON public.support_reps
  FOR SELECT TO authenticated USING (public.is_super_admin() OR public.support_is_rep(auth.uid()));

DROP POLICY IF EXISTS "Anyone can submit forms" ON public.form_submissions;
CREATE POLICY "Clients submit own active forms" ON public.form_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    client_id IS NOT NULL
    AND public.client_owns_client_record(client_id)
    AND EXISTS (SELECT 1 FROM public.forms f WHERE f.id = form_id AND f.is_active = true)
  );

DROP POLICY IF EXISTS "Authenticated users can upload wedding images" ON storage.objects;
CREATE POLICY "Clients upload images to own wedding site" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'wedding-sites'
    AND EXISTS (
      SELECT 1 FROM public.wedding_websites w
      JOIN public.clients c ON c.id = w.client_id
      WHERE w.id::text = (storage.foldername(name))[1] AND c.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "Authenticated users can update own wedding images" ON storage.objects;
CREATE POLICY "Clients update images in own wedding site" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'wedding-sites'
    AND EXISTS (
      SELECT 1 FROM public.wedding_websites w
      JOIN public.clients c ON c.id = w.client_id
      WHERE w.id::text = (storage.foldername(name))[1] AND c.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "Authenticated users can delete own wedding images" ON storage.objects;
CREATE POLICY "Clients delete images in own wedding site" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'wedding-sites'
    AND EXISTS (
      SELECT 1 FROM public.wedding_websites w
      JOIN public.clients c ON c.id = w.client_id
      WHERE w.id::text = (storage.foldername(name))[1] AND c.user_id = auth.uid()
    )
  );