DELETE FROM voicemails a
USING voicemails b
WHERE a.twilio_recording_sid = b.twilio_recording_sid
  AND a.twilio_recording_sid IS NOT NULL
  AND a.created_at > b.created_at;

CREATE UNIQUE INDEX IF NOT EXISTS voicemails_twilio_recording_sid_uniq
  ON voicemails (twilio_recording_sid)
  WHERE twilio_recording_sid IS NOT NULL;

DELETE FROM client_comments
WHERE comm_type = 'voicemail'
  AND subject LIKE 'voicemail:%'
  AND NOT EXISTS (
    SELECT 1 FROM voicemails v
    WHERE 'voicemail:' || v.id::text = client_comments.subject
  );