ALTER TABLE public.organizations
ADD COLUMN IF NOT EXISTS tax_country text NOT NULL DEFAULT 'US';

ALTER TABLE public.organizations
DROP CONSTRAINT IF EXISTS organizations_tax_country_check;

ALTER TABLE public.organizations
ADD CONSTRAINT organizations_tax_country_check
CHECK (tax_country IN ('US', 'CA', 'AU'));