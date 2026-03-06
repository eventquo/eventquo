
ALTER TABLE public.bug_reports
  ADD COLUMN IF NOT EXISTS is_known_issue boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS admin_title text,
  ADD COLUMN IF NOT EXISTS admin_description text,
  ADD COLUMN IF NOT EXISTS estimated_fix_date date,
  ADD COLUMN IF NOT EXISTS report_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS parent_bug_id uuid REFERENCES public.bug_reports(id) ON DELETE SET NULL;

-- RLS policy for public read access to known issues
CREATE POLICY "Anyone can view known issues"
  ON public.bug_reports
  FOR SELECT
  USING (is_known_issue = true AND parent_bug_id IS NULL);

-- DB function to increment report count (for the "I have this issue too" button)
CREATE OR REPLACE FUNCTION public.increment_known_issue_count(issue_id uuid)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.bug_reports
  SET report_count = report_count + 1
  WHERE id = issue_id AND is_known_issue = true;
END;
$$;
