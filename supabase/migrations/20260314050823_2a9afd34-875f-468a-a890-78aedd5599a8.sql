
-- Expense categories table
CREATE TABLE public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#6b7280',
  icon text DEFAULT 'receipt',
  is_default boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org expense categories" ON public.expense_categories
  FOR ALL TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Expenses table
CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.expense_categories(id) ON DELETE SET NULL,
  description text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'cad',
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  vendor_name text,
  trip_id uuid REFERENCES public.trips(id) ON DELETE SET NULL,
  receipt_url text,
  receipt_file_name text,
  notes text,
  is_tax_deductible boolean NOT NULL DEFAULT true,
  tax_amount numeric DEFAULT 0,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage org expenses" ON public.expenses
  FOR ALL TO authenticated
  USING ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin())
  WITH CHECK ((is_admin() AND org_id = get_user_org_id()) OR is_super_admin());

-- Trigger for updated_at
CREATE TRIGGER set_expenses_updated_at BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER set_expense_categories_updated_at BEFORE UPDATE ON public.expense_categories
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Auto-set org_id triggers
CREATE TRIGGER set_expenses_org_id BEFORE INSERT ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION set_org_id();

CREATE TRIGGER set_expense_categories_org_id BEFORE INSERT ON public.expense_categories
  FOR EACH ROW EXECUTE FUNCTION set_org_id();

-- Receipt storage bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('expense-receipts', 'expense-receipts', false);

-- Storage RLS for receipts
CREATE POLICY "Admins upload expense receipts" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'expense-receipts' AND is_admin());

CREATE POLICY "Admins read expense receipts" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'expense-receipts' AND is_admin());

CREATE POLICY "Admins delete expense receipts" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'expense-receipts' AND is_admin());
