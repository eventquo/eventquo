-- Referral settings (singleton config)
CREATE TABLE public.referral_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  default_commission_type text NOT NULL DEFAULT 'percentage',
  default_commission_value numeric NOT NULL DEFAULT 10,
  default_commission_term text NOT NULL DEFAULT 'lifetime',
  agreement_text text NOT NULL DEFAULT '',
  cookie_duration_days integer NOT NULL DEFAULT 30,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.referral_settings ENABLE ROW LEVEL SECURITY;

INSERT INTO public.referral_settings (id) VALUES (gen_random_uuid());

CREATE POLICY "Super admins manage referral settings"
  ON public.referral_settings FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Referrers can read referral settings"
  ON public.referral_settings FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'referrer'));

-- Referrers table
CREATE TABLE public.referrers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  referral_code text NOT NULL UNIQUE,
  commission_type text NOT NULL DEFAULT 'percentage',
  commission_value numeric NOT NULL DEFAULT 10,
  commission_term text NOT NULL DEFAULT 'lifetime',
  is_super_referrer boolean NOT NULL DEFAULT false,
  assigned_country text,
  status text NOT NULL DEFAULT 'active',
  agreement_accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.referrers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage referrers"
  ON public.referrers FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Referrers can view own record"
  ON public.referrers FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Referrals table
CREATE TABLE public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES public.referrers(id) ON DELETE CASCADE,
  referred_user_id uuid,
  referred_email text,
  referred_org_id uuid,
  attribution_type text NOT NULL DEFAULT 'link',
  subscription_plan text,
  subscription_amount numeric NOT NULL DEFAULT 0,
  commission_earned numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage referrals"
  ON public.referrals FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Referrers can view own referrals"
  ON public.referrals FOR SELECT TO authenticated
  USING (referrer_id IN (SELECT id FROM public.referrers WHERE user_id = auth.uid()));

-- Referrer payouts
CREATE TABLE public.referrer_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES public.referrers(id) ON DELETE CASCADE,
  amount numeric NOT NULL DEFAULT 0,
  period_start date NOT NULL,
  period_end date NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  paid_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.referrer_payouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage payouts"
  ON public.referrer_payouts FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Referrers can view own payouts"
  ON public.referrer_payouts FOR SELECT TO authenticated
  USING (referrer_id IN (SELECT id FROM public.referrers WHERE user_id = auth.uid()));

-- Referral link clicks
CREATE TABLE public.referral_link_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES public.referrers(id) ON DELETE CASCADE,
  referral_code text NOT NULL,
  ip_address text,
  country text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.referral_link_clicks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins manage clicks"
  ON public.referral_link_clicks FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Referrers can view own clicks"
  ON public.referral_link_clicks FOR SELECT TO authenticated
  USING (referrer_id IN (SELECT id FROM public.referrers WHERE user_id = auth.uid()));

CREATE POLICY "Allow click tracking inserts"
  ON public.referral_link_clicks FOR INSERT TO anon
  WITH CHECK (true);

-- Updated_at triggers
CREATE TRIGGER update_referrers_updated_at BEFORE UPDATE ON public.referrers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_referrals_updated_at BEFORE UPDATE ON public.referrals
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_referral_settings_updated_at BEFORE UPDATE ON public.referral_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();