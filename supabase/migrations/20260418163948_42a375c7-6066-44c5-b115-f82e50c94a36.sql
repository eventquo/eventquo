
-- Voicemail schedules table
CREATE TABLE public.voicemail_schedules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  audio_url TEXT,
  audio_path TEXT,
  ring_phones BOOLEAN NOT NULL DEFAULT true,
  timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',
  days_of_week INTEGER[] NOT NULL DEFAULT '{1,2,3,4,5}',
  start_time TIME NOT NULL DEFAULT '09:00',
  end_time TIME NOT NULL DEFAULT '17:00',
  priority INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_voicemail_schedules_org ON public.voicemail_schedules(org_id, is_active, priority);

ALTER TABLE public.voicemail_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins manage their voicemail schedules"
  ON public.voicemail_schedules
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.org_id = voicemail_schedules.org_id
        AND ur.role IN ('admin','super_admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.org_id = voicemail_schedules.org_id
        AND ur.role IN ('admin','super_admin')
    )
  );

CREATE TRIGGER update_voicemail_schedules_updated_at
  BEFORE UPDATE ON public.voicemail_schedules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Storage policies on existing 'voicemails' bucket for greeting uploads
-- Path convention: greetings/{org_id}/{filename}
CREATE POLICY "Org admins upload voicemail greetings"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'voicemails'
    AND (storage.foldername(name))[1] = 'greetings'
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.org_id::text = (storage.foldername(name))[2]
        AND ur.role IN ('admin','super_admin')
    )
  );

CREATE POLICY "Org admins read voicemail greetings"
  ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'voicemails'
    AND (storage.foldername(name))[1] = 'greetings'
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.org_id::text = (storage.foldername(name))[2]
        AND ur.role IN ('admin','super_admin')
    )
  );

CREATE POLICY "Org admins delete voicemail greetings"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'voicemails'
    AND (storage.foldername(name))[1] = 'greetings'
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.org_id::text = (storage.foldername(name))[2]
        AND ur.role IN ('admin','super_admin')
    )
  );

CREATE POLICY "Org admins update voicemail greetings"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'voicemails'
    AND (storage.foldername(name))[1] = 'greetings'
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.org_id::text = (storage.foldername(name))[2]
        AND ur.role IN ('admin','super_admin')
    )
  );
