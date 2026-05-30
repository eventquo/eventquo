CREATE OR REPLACE FUNCTION public.get_partner_referral_stats(_partner_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_referrer_id uuid;
  v_total int := 0;
  v_paid int := 0;
  v_pending int := 0;
  v_total_commission numeric := 0;
  v_pending_commission numeric := 0;
  v_paid_commission numeric := 0;
  v_last timestamp with time zone;
BEGIN
  IF NOT (public.is_partner_admin_of(_partner_id) OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT referrer_id INTO v_referrer_id FROM public.partners WHERE id = _partner_id;
  IF v_referrer_id IS NULL THEN
    RETURN jsonb_build_object('linked', false);
  END IF;

  SELECT
    count(*),
    count(*) FILTER (WHERE status = 'paid'),
    count(*) FILTER (WHERE status = 'pending'),
    coalesce(sum(commission_earned), 0),
    coalesce(sum(commission_earned) FILTER (WHERE status = 'pending'), 0),
    coalesce(sum(commission_earned) FILTER (WHERE status = 'paid'), 0),
    max(created_at)
  INTO v_total, v_paid, v_pending, v_total_commission, v_pending_commission, v_paid_commission, v_last
  FROM public.referrals
  WHERE referrer_id = v_referrer_id;

  RETURN jsonb_build_object(
    'linked', true,
    'referrer_id', v_referrer_id,
    'total_referrals', v_total,
    'paid_referrals', v_paid,
    'pending_referrals', v_pending,
    'total_commission', v_total_commission,
    'pending_commission', v_pending_commission,
    'paid_commission', v_paid_commission,
    'last_referral_at', v_last
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_partner_referral_stats(uuid) TO authenticated;