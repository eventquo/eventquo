
-- Fix all restrictive policies to be permissive

-- trips
DROP POLICY IF EXISTS "Admins manage trips" ON public.trips;
DROP POLICY IF EXISTS "Clients view own trips" ON public.trips;
CREATE POLICY "Admins manage trips" ON public.trips FOR ALL USING (is_admin());
CREATE POLICY "Clients view own trips" ON public.trips FOR SELECT USING (client_id = get_client_id_for_user());

-- clients
DROP POLICY IF EXISTS "Admins manage clients" ON public.clients;
DROP POLICY IF EXISTS "Clients view own record" ON public.clients;
CREATE POLICY "Admins manage clients" ON public.clients FOR ALL USING (is_admin());
CREATE POLICY "Clients view own record" ON public.clients FOR SELECT USING (auth.uid() = user_id);

-- payments
DROP POLICY IF EXISTS "Admins manage payments" ON public.payments;
DROP POLICY IF EXISTS "Clients view own payments" ON public.payments;
CREATE POLICY "Admins manage payments" ON public.payments FOR ALL USING (is_admin());
CREATE POLICY "Clients view own payments" ON public.payments FOR SELECT USING (client_id = get_client_id_for_user());

-- chat_messages
DROP POLICY IF EXISTS "Admins manage chat messages" ON public.chat_messages;
DROP POLICY IF EXISTS "Clients view own chat messages" ON public.chat_messages;
DROP POLICY IF EXISTS "Clients send chat messages" ON public.chat_messages;
CREATE POLICY "Admins manage chat messages" ON public.chat_messages FOR ALL USING (is_admin());
CREATE POLICY "Clients view own chat messages" ON public.chat_messages FOR SELECT USING (client_id = get_client_id_for_user());
CREATE POLICY "Clients send chat messages" ON public.chat_messages FOR INSERT WITH CHECK (client_id = get_client_id_for_user() AND sender_role = 'client');

-- itinerary_items
DROP POLICY IF EXISTS "Admins manage itinerary items" ON public.itinerary_items;
DROP POLICY IF EXISTS "Clients view own itinerary" ON public.itinerary_items;
CREATE POLICY "Admins manage itinerary items" ON public.itinerary_items FOR ALL USING (is_admin());
CREATE POLICY "Clients view own itinerary" ON public.itinerary_items FOR SELECT USING (EXISTS (SELECT 1 FROM trips WHERE trips.id = itinerary_items.trip_id AND trips.client_id = get_client_id_for_user()));

-- itinerary_item_notes
DROP POLICY IF EXISTS "Admins manage item notes" ON public.itinerary_item_notes;
DROP POLICY IF EXISTS "Clients view own item notes" ON public.itinerary_item_notes;
CREATE POLICY "Admins manage item notes" ON public.itinerary_item_notes FOR ALL USING (is_admin());
CREATE POLICY "Clients view own item notes" ON public.itinerary_item_notes FOR SELECT USING (EXISTS (SELECT 1 FROM itinerary_items ii JOIN trips t ON t.id = ii.trip_id WHERE ii.id = itinerary_item_notes.item_id AND t.client_id = get_client_id_for_user()));

-- itinerary_item_communications
DROP POLICY IF EXISTS "Admins manage item comms" ON public.itinerary_item_communications;
CREATE POLICY "Admins manage item comms" ON public.itinerary_item_communications FOR ALL USING (is_admin());

-- client_comments
DROP POLICY IF EXISTS "Admins can manage client comments" ON public.client_comments;
CREATE POLICY "Admins can manage client comments" ON public.client_comments FOR ALL USING (is_admin());

-- trip_updates
DROP POLICY IF EXISTS "Admins manage trip updates" ON public.trip_updates;
DROP POLICY IF EXISTS "Clients view own trip updates" ON public.trip_updates;
CREATE POLICY "Admins manage trip updates" ON public.trip_updates FOR ALL USING (is_admin());
CREATE POLICY "Clients view own trip updates" ON public.trip_updates FOR SELECT USING (EXISTS (SELECT 1 FROM trips WHERE trips.id = trip_updates.trip_id AND trips.client_id = get_client_id_for_user()));

-- trip_files
DROP POLICY IF EXISTS "Admins manage trip files" ON public.trip_files;
DROP POLICY IF EXISTS "Clients view own trip files" ON public.trip_files;
CREATE POLICY "Admins manage trip files" ON public.trip_files FOR ALL USING (is_admin());
CREATE POLICY "Clients view own trip files" ON public.trip_files FOR SELECT USING (EXISTS (SELECT 1 FROM trips WHERE trips.id = trip_files.trip_id AND trips.client_id = get_client_id_for_user()));

-- user_roles
DROP POLICY IF EXISTS "Users can view own role" ON public.user_roles;
DROP POLICY IF EXISTS "Admins manage roles" ON public.user_roles;
CREATE POLICY "Users can view own role" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins manage roles" ON public.user_roles FOR ALL USING (is_admin());

-- profiles
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id OR is_admin());
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id OR is_admin());
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- vendors
DROP POLICY IF EXISTS "Admins manage vendors" ON public.vendors;
CREATE POLICY "Admins manage vendors" ON public.vendors FOR ALL USING (is_admin());

-- vendor_communications
DROP POLICY IF EXISTS "Admins manage vendor comms" ON public.vendor_communications;
CREATE POLICY "Admins manage vendor comms" ON public.vendor_communications FOR ALL USING (is_admin());

-- vendor_files
DROP POLICY IF EXISTS "Admins manage vendor files" ON public.vendor_files;
CREATE POLICY "Admins manage vendor files" ON public.vendor_files FOR ALL USING (is_admin());
