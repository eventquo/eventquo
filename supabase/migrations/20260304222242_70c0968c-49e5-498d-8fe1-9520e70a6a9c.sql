
-- Add file columns to client_comments
ALTER TABLE public.client_comments ADD COLUMN IF NOT EXISTS file_name text;
ALTER TABLE public.client_comments ADD COLUMN IF NOT EXISTS file_url text;

-- Create storage bucket for communication attachments
INSERT INTO storage.buckets (id, name, public) VALUES ('comm-attachments', 'comm-attachments', true)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: admins can upload
CREATE POLICY "Admins upload comm attachments"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'comm-attachments' AND (public.is_admin() OR public.is_super_admin()));

-- Storage RLS: admins can read
CREATE POLICY "Admins read comm attachments"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'comm-attachments' AND (public.is_admin() OR public.is_super_admin()));

-- Storage RLS: admins can delete
CREATE POLICY "Admins delete comm attachments"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'comm-attachments' AND (public.is_admin() OR public.is_super_admin()));

-- Create message_templates table for quick reusable message snippets
CREATE TABLE public.message_templates (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid REFERENCES public.organizations(id),
  name text NOT NULL,
  body text NOT NULL DEFAULT '',
  channel text NOT NULL DEFAULT 'both',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org message templates"
ON public.message_templates FOR ALL
TO authenticated
USING ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin())
WITH CHECK ((is_admin() AND (org_id = get_user_org_id())) OR is_super_admin());

-- Super admin system-level templates (org_id IS NULL)
CREATE POLICY "Super admins manage system templates"
ON public.message_templates FOR ALL
TO authenticated
USING (is_super_admin() AND org_id IS NULL)
WITH CHECK (is_super_admin() AND org_id IS NULL);

-- Auto set org_id trigger
CREATE TRIGGER set_message_templates_org_id
  BEFORE INSERT ON public.message_templates
  FOR EACH ROW EXECUTE FUNCTION set_org_id();

CREATE TRIGGER update_message_templates_updated_at
  BEFORE UPDATE ON public.message_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
