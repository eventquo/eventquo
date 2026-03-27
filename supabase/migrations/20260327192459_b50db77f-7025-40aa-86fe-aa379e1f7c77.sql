
CREATE OR REPLACE FUNCTION public.recalc_rental_order_total()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_order_id uuid;
  v_subtotal numeric;
  v_tax_rate numeric;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_order_id := OLD.order_id;
  ELSE
    v_order_id := NEW.order_id;
  END IF;

  SELECT COALESCE(SUM(subtotal), 0) INTO v_subtotal
  FROM rental_order_items WHERE order_id = v_order_id;

  SELECT tax_rate INTO v_tax_rate FROM rental_orders WHERE id = v_order_id;

  UPDATE rental_orders
  SET subtotal = v_subtotal,
      total = v_subtotal * (1 + COALESCE(v_tax_rate, 0) / 100),
      updated_at = now()
  WHERE id = v_order_id;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_recalc_rental_order_total
AFTER INSERT OR UPDATE OR DELETE ON public.rental_order_items
FOR EACH ROW
EXECUTE FUNCTION public.recalc_rental_order_total();
