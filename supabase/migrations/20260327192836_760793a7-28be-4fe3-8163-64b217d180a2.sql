
CREATE TABLE public.rental_booking_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.rental_orders(id) ON DELETE CASCADE NOT NULL,
  org_id uuid REFERENCES public.organizations(id) NOT NULL,
  token text UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  agreement_template_id uuid REFERENCES public.agreement_templates(id) DEFAULT NULL,
  payment_method text NOT NULL DEFAULT 'both',
  status text NOT NULL DEFAULT 'active',
  viewed_at timestamptz DEFAULT NULL,
  signed_at timestamptz DEFAULT NULL,
  signed_by_name text DEFAULT NULL,
  signature_data text DEFAULT NULL,
  paid_at timestamptz DEFAULT NULL,
  client_payment_method text DEFAULT NULL,
  etransfer_date text DEFAULT NULL,
  completed_at timestamptz DEFAULT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.rental_booking_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage rental booking links"
ON public.rental_booking_links
FOR ALL
TO authenticated
USING (public.is_admin() AND org_id = public.get_user_org_id())
WITH CHECK (public.is_admin() AND org_id = public.get_user_org_id());

CREATE TRIGGER set_rental_booking_links_updated_at
BEFORE UPDATE ON public.rental_booking_links
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER set_rental_booking_links_org_id
BEFORE INSERT ON public.rental_booking_links
FOR EACH ROW EXECUTE FUNCTION public.set_org_id();
