
-- Add location columns to page_views
ALTER TABLE public.page_views
  ADD COLUMN IF NOT EXISTS ip_address text,
  ADD COLUMN IF NOT EXISTS country text,
  ADD COLUMN IF NOT EXISTS region text,
  ADD COLUMN IF NOT EXISTS city text;

-- Create excluded_ips table for super admins
CREATE TABLE public.excluded_ips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address text NOT NULL UNIQUE,
  label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL
);

ALTER TABLE public.excluded_ips ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage excluded ips"
  ON public.excluded_ips
  FOR ALL
  TO authenticated
  USING (is_super_admin())
  WITH CHECK (is_super_admin());
