-- EMERGENCY: Pause all live flows to stop sending
UPDATE flows SET status = 'draft' WHERE status = 'live';

-- Delete all duplicate scheduled step runs (keep only earliest per enrollment+step)
DELETE FROM flow_step_runs
WHERE status = 'scheduled'
AND id NOT IN (
  SELECT DISTINCT ON (enrollment_id, step_id) id
  FROM flow_step_runs
  WHERE status = 'scheduled'
  ORDER BY enrollment_id, step_id, created_at ASC
);