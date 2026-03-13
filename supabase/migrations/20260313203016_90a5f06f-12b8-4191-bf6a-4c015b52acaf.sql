ALTER TABLE public.message_templates ADD COLUMN IF NOT EXISTS builder_data jsonb;
COMMENT ON COLUMN public.message_templates.builder_data IS 'JSON data for the drag-and-drop email builder';