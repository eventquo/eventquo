-- Delete duplicate flow_step_runs, keeping only the first (earliest) run per enrollment+step
DELETE FROM flow_step_runs
WHERE id NOT IN (
  SELECT DISTINCT ON (enrollment_id, step_id) id
  FROM flow_step_runs
  ORDER BY enrollment_id, step_id, created_at ASC
)
AND status = 'scheduled';

-- Add a unique partial index to prevent future duplicates
CREATE UNIQUE INDEX IF NOT EXISTS uq_flow_step_runs_enrollment_step
ON flow_step_runs (enrollment_id, step_id)
WHERE status = 'scheduled';