ALTER TABLE public.wedding_websites ADD COLUMN IF NOT EXISTS registry_items jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.wedding_websites ADD COLUMN IF NOT EXISTS faq_items jsonb DEFAULT '[]'::jsonb;