
-- Add org_id column
ALTER TABLE public.email_unsubscribe_tokens
ADD COLUMN org_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;

-- Drop old unique constraint on email only
ALTER TABLE public.email_unsubscribe_tokens
DROP CONSTRAINT email_unsubscribe_tokens_email_key;

-- Add new unique constraint scoped to org
ALTER TABLE public.email_unsubscribe_tokens
ADD CONSTRAINT email_unsubscribe_tokens_email_org_key UNIQUE (email, org_id);
