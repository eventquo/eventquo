-- Recompute is_archived for previously-ingested emails so the EventQuo Inbox
-- mirrors the actual Gmail inbox (not "All Mail").
-- An email is considered NOT archived only when it has an "inbox" folder membership.
WITH inbox_membership AS (
  SELECT emf.email_id
  FROM public.email_message_folders emf
  JOIN public.email_folders ef ON ef.id = emf.folder_id
  WHERE ef.type = 'inbox'
)
UPDATE public.emails e
SET is_archived = TRUE
WHERE e.direction = 'inbound'
  AND COALESCE(e.is_trashed, false) = false
  AND COALESCE(e.is_draft, false) = false
  AND NOT EXISTS (SELECT 1 FROM inbox_membership im WHERE im.email_id = e.id)
  AND EXISTS (
    SELECT 1 FROM public.email_message_folders emf WHERE emf.email_id = e.id
  );