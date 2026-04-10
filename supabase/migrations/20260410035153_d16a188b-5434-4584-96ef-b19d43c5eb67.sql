ALTER TABLE public.event_task_template_items
ADD COLUMN relative_to text NOT NULL DEFAULT 'event_date';

COMMENT ON COLUMN public.event_task_template_items.relative_to IS 'What date the due date is relative to: event_date or creation_date';