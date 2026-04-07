-- Add org_id column
ALTER TABLE public.alert_preferences ADD COLUMN org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;

-- Backfill org_id from user_roles for existing preferences
UPDATE public.alert_preferences ap
SET org_id = (
  SELECT ur.org_id FROM public.user_roles ur
  WHERE ur.user_id = ap.user_id AND ur.role = 'admin'
  LIMIT 1
)
WHERE ap.org_id IS NULL;

-- Drop old unique constraint
ALTER TABLE public.alert_preferences DROP CONSTRAINT alert_preferences_user_id_action_key_key;

-- Add new unique constraint with org_id
ALTER TABLE public.alert_preferences ADD CONSTRAINT alert_preferences_user_org_action_key UNIQUE (user_id, org_id, action_key);

-- Make org_id NOT NULL after backfill
ALTER TABLE public.alert_preferences ALTER COLUMN org_id SET NOT NULL;