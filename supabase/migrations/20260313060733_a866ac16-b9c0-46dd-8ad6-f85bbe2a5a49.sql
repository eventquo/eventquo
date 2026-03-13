
INSERT INTO storage.buckets (id, name, public) VALUES ('vendor-receipts', 'vendor-receipts', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Admins can upload vendor receipts"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'vendor-receipts' AND public.is_admin());

CREATE POLICY "Admins can read vendor receipts"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'vendor-receipts' AND public.is_admin());

CREATE POLICY "Admins can delete vendor receipts"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'vendor-receipts' AND public.is_admin());
