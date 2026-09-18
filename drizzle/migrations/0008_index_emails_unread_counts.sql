CREATE INDEX IF NOT EXISTS idx_emails_unread_inbound
ON public.emails (user_id)
WHERE direction = 'inbound'
  AND is_read = false
  AND is_archived IS NOT TRUE
  AND is_trashed IS NOT TRUE
  AND is_draft IS NOT TRUE;