DROP POLICY IF EXISTS "Anyone can log form attempts" ON public.form_attempts;
CREATE POLICY "Anyone can log valid form attempts" ON public.form_attempts
FOR INSERT TO anon, authenticated
WITH CHECK (
  status IN ('success','error')
  AND length(form_name) BETWEEN 1 AND 100
  AND (error_message IS NULL OR length(error_message) <= 2000)
  AND (page_url IS NULL OR length(page_url) <= 500)
  AND (user_agent IS NULL OR length(user_agent) <= 1000)
  AND (form_data IS NULL OR (jsonb_typeof(form_data) = 'object' AND pg_column_size(form_data) <= 8192))
  AND created_at >= now() - interval '5 minutes' AND created_at <= now() + interval '5 minutes'
);