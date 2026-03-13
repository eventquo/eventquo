-- Re-schedule Email Two for the 92 enrollments that lost their step run during cleanup
INSERT INTO flow_step_runs (enrollment_id, step_id, scheduled_at, status)
SELECT 
  fsr.enrollment_id,
  'bac0e283-b481-4c47-8e6f-8d0656e084d0'::uuid,
  '2026-03-16 09:00:00+00'::timestamptz,
  'scheduled'
FROM flow_step_runs fsr
JOIN flow_steps fs ON fs.id = fsr.step_id
WHERE fsr.status = 'completed'
AND fs.sort_order = 0
AND fsr.enrollment_id NOT IN (
  SELECT enrollment_id FROM flow_step_runs fsr2
  JOIN flow_steps fs2 ON fs2.id = fsr2.step_id
  WHERE fs2.sort_order > 0
)
ON CONFLICT DO NOTHING;