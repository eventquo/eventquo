-- Add DELETE policy for voicemails
CREATE POLICY "Admins can delete own org voicemails"
ON public.voicemails
FOR DELETE
TO authenticated
USING (org_id = get_user_org_id());

-- Add voicemail to comm_type enum
ALTER TYPE public.comm_type ADD VALUE IF NOT EXISTS 'voicemail';