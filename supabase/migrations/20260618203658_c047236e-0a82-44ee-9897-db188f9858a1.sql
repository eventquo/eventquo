-- Backfill is_archived for inbound emails that are not actually in the provider's Inbox folder.
-- This mirrors Gmail/Outlook semantics so the EventQuo Inbox stops behaving like "All Mail".
UPDATE public.emails e
SET is_archived = true
WHERE e.direction = 'inbound'
  AND COALESCE(e.is_trashed, false) = false
  AND COALESCE(e.is_draft, false) = false
  AND COALESCE(e.is_archived, false) = false
  AND NOT EXISTS (
    SELECT 1
    FROM public.email_message_folders emf
    JOIN public.email_folders f ON f.id = emf.folder_id
    WHERE emf.email_id = e.id
      AND f.type = 'inbox'
  );