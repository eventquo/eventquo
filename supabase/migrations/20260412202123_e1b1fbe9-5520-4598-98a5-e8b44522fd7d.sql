
-- Quo balances table
CREATE TABLE public.quo_balances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  monthly_quos INTEGER NOT NULL DEFAULT 50,
  top_up_quos INTEGER NOT NULL DEFAULT 0,
  monthly_reset_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT date_trunc('month', now()),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(org_id)
);

ALTER TABLE public.quo_balances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own org quo balances"
  ON public.quo_balances FOR SELECT TO authenticated
  USING (org_id IN (SELECT org_id FROM public.user_roles WHERE user_id = auth.uid()));

-- Quo transaction log
CREATE TABLE public.quo_transactions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  action TEXT NOT NULL,
  amount INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'monthly',
  monthly_after INTEGER NOT NULL DEFAULT 0,
  top_up_after INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.quo_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own org quo transactions"
  ON public.quo_transactions FOR SELECT TO authenticated
  USING (org_id IN (SELECT org_id FROM public.user_roles WHERE user_id = auth.uid()));

-- Trigger for updated_at
CREATE TRIGGER update_quo_balances_updated_at
  BEFORE UPDATE ON public.quo_balances
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
