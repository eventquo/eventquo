create or replace function public.get_flow_step_run_counts(_flow_id uuid)
returns table (step_id uuid, status public.flow_step_run_status, cnt bigint)
language sql
stable
security definer
set search_path = public
as $$
  select r.step_id, r.status, count(*)::bigint
  from public.flow_step_runs r
  join public.flow_steps s on s.id = r.step_id
  join public.flows f on f.id = s.flow_id
  where f.id = _flow_id
    and (public.is_super_admin() or (public.is_admin() and f.org_id = public.get_user_org_id()))
  group by r.step_id, r.status
$$;

grant execute on function public.get_flow_step_run_counts(uuid) to authenticated;