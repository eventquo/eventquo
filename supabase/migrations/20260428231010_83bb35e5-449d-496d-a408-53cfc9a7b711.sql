UPDATE public.call_log cl
SET status = 'no-answer'
WHERE status = 'voicemail'
  AND NOT EXISTS (
    SELECT 1 FROM public.voicemails v WHERE v.twilio_call_sid = cl.twilio_sid
  );