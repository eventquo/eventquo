
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats(p_org_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_allowed boolean;
  v_result jsonb;
  v_total_clients int;
  v_leads int;
  v_booked int;
  v_current int;
  v_total_events int;
  v_active_events int;
  v_total_vendors int;
  v_pending_payments int;
  v_total_revenue numeric;
  v_monthly jsonb;
  v_pipeline jsonb;
  v_types jsonb;
  v_recent jsonb;
  v_upcoming jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_uid
      AND (
        (role = 'admin' AND org_id = p_org_id)
        OR role = 'super_admin'
      )
  ) INTO v_allowed;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT count(*) INTO v_total_clients FROM public.clients WHERE org_id = p_org_id;
  SELECT count(*) INTO v_leads FROM public.clients WHERE org_id = p_org_id AND client_type = 'lead';
  SELECT count(*) INTO v_booked FROM public.clients WHERE org_id = p_org_id AND client_type = 'booked';
  SELECT count(*) INTO v_current FROM public.clients WHERE org_id = p_org_id AND client_type = 'current';

  SELECT count(*) INTO v_total_events FROM public.trips WHERE org_id = p_org_id;
  SELECT count(*) INTO v_active_events FROM public.trips
    WHERE org_id = p_org_id
      AND status IN ('draft','published','editing','inquiry','booking','booked');

  SELECT count(*) INTO v_total_vendors FROM public.vendors WHERE org_id = p_org_id;

  SELECT count(*) INTO v_pending_payments
  FROM public.payments p
  JOIN public.clients c ON c.id = p.client_id
  WHERE c.org_id = p_org_id AND p.status = 'pending';

  SELECT coalesce(sum(p.amount), 0) INTO v_total_revenue
  FROM public.payments p
  JOIN public.clients c ON c.id = p.client_id
  WHERE c.org_id = p_org_id AND p.status = 'paid';

  -- Monthly earnings (last 6 months including current)
  WITH months AS (
    SELECT date_trunc('month', (date_trunc('month', now()) - (i || ' months')::interval))::date AS m
    FROM generate_series(0, 5) i
  ),
  paid AS (
    SELECT date_trunc('month', p.created_at)::date AS m, sum(p.amount) AS amt
    FROM public.payments p
    JOIN public.clients c ON c.id = p.client_id
    WHERE c.org_id = p_org_id
      AND p.status = 'paid'
      AND p.created_at >= date_trunc('month', now()) - interval '5 months'
    GROUP BY 1
  )
  SELECT jsonb_agg(
    jsonb_build_object(
      'month', to_char(months.m, 'Mon YY'),
      'amount', coalesce(paid.amt, 0)
    ) ORDER BY months.m
  ) INTO v_monthly
  FROM months LEFT JOIN paid USING (m);

  -- Pipeline stage counts
  SELECT coalesce(jsonb_agg(jsonb_build_object('stageId', pipeline_stage_id, 'count', cnt)), '[]'::jsonb)
  INTO v_pipeline
  FROM (
    SELECT pipeline_stage_id, count(*) AS cnt
    FROM public.clients
    WHERE org_id = p_org_id
    GROUP BY pipeline_stage_id
  ) x;

  -- Type counts
  SELECT coalesce(jsonb_object_agg(client_type, cnt), '{}'::jsonb)
  INTO v_types
  FROM (
    SELECT client_type, count(*) AS cnt
    FROM public.clients
    WHERE org_id = p_org_id
    GROUP BY client_type
  ) x;

  -- Recent contacts (5 most recent)
  SELECT coalesce(jsonb_agg(row_to_json(rc)), '[]'::jsonb) INTO v_recent
  FROM (
    SELECT id, first_name, last_name, client_type, created_at, pipeline_stage_id
    FROM public.clients
    WHERE org_id = p_org_id
    ORDER BY created_at DESC
    LIMIT 5
  ) rc;

  -- Upcoming events (next 5)
  SELECT coalesce(jsonb_agg(row_to_json(ue)), '[]'::jsonb) INTO v_upcoming
  FROM (
    SELECT id, name, destination, start_date, status
    FROM public.trips
    WHERE org_id = p_org_id
      AND start_date IS NOT NULL
      AND start_date >= current_date
    ORDER BY start_date ASC
    LIMIT 5
  ) ue;

  v_result := jsonb_build_object(
    'totalClients', v_total_clients,
    'leads', v_leads,
    'booked', v_booked,
    'current', v_current,
    'totalEvents', v_total_events,
    'activeEvents', v_active_events,
    'totalVendors', v_total_vendors,
    'pendingPayments', v_pending_payments,
    'totalRevenue', v_total_revenue,
    'monthlyEarnings', coalesce(v_monthly, '[]'::jsonb),
    'pipelineStageCounts', v_pipeline,
    'clientTypeCounts', v_types,
    'recentClients', v_recent,
    'upcomingEvents', v_upcoming
  );

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_stats(uuid) TO authenticated;
