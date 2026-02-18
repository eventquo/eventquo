
CREATE POLICY "Clients view own item comms"
ON public.itinerary_item_communications
FOR SELECT
USING (
  EXISTS (
    SELECT 1
    FROM itinerary_items ii
    JOIN trips t ON t.id = ii.trip_id
    WHERE ii.id = itinerary_item_communications.item_id
    AND t.client_id = get_client_id_for_user()
  )
);
