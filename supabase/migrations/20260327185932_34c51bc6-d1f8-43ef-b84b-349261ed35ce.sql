
CREATE OR REPLACE FUNCTION public.get_rental_item_available_qty(
  p_inventory_item_id uuid,
  p_delivery_date timestamptz,
  p_pickup_date timestamptz,
  p_exclude_order_id uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(ri.quantity_owned, 0) - COALESCE(
    (SELECT SUM(roi.quantity)::integer
     FROM rental_order_items roi
     JOIN rental_orders ro ON ro.id = roi.order_id
     WHERE roi.inventory_item_id = p_inventory_item_id
       AND ro.status NOT IN ('cancelled', 'returned')
       AND ro.delivery_date < p_pickup_date
       AND ro.pickup_date > p_delivery_date
       AND (p_exclude_order_id IS NULL OR ro.id <> p_exclude_order_id)
    ), 0)
  FROM rental_inventory ri
  WHERE ri.id = p_inventory_item_id;
$$;
