-- Add scope to tags and tag_groups so they can be split into Contact / Vendor tabs
ALTER TABLE public.tag_groups ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'contact';
ALTER TABLE public.tags ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'contact';

-- Constrain to known values
DO $$ BEGIN
  ALTER TABLE public.tag_groups ADD CONSTRAINT tag_groups_scope_chk CHECK (scope IN ('contact','vendor'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.tags ADD CONSTRAINT tags_scope_chk CHECK (scope IN ('contact','vendor'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Backfill: any tag already linked to vendor_tags should be flagged 'vendor'
UPDATE public.tags t
SET scope = 'vendor'
WHERE EXISTS (SELECT 1 FROM public.vendor_tags vt WHERE vt.tag_id = t.id)
  AND NOT EXISTS (SELECT 1 FROM public.contact_tags ct WHERE ct.tag_id = t.id);

-- Backfill groups: if all tags in the group are vendor, mark group vendor
UPDATE public.tag_groups g
SET scope = 'vendor'
WHERE EXISTS (SELECT 1 FROM public.tags t WHERE t.group_id = g.id)
  AND NOT EXISTS (SELECT 1 FROM public.tags t WHERE t.group_id = g.id AND t.scope = 'contact');

CREATE INDEX IF NOT EXISTS idx_tags_scope ON public.tags(org_id, scope);
CREATE INDEX IF NOT EXISTS idx_tag_groups_scope ON public.tag_groups(org_id, scope);