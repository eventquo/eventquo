
-- Alert action categories
CREATE TABLE public.alert_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  label text NOT NULL,
  description text,
  category text NOT NULL DEFAULT 'general',
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.alert_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can read alert actions"
  ON public.alert_actions FOR SELECT TO authenticated
  USING (true);

-- Seed default alert actions
INSERT INTO public.alert_actions (key, label, description, category, sort_order) VALUES
  ('new_contact', 'New Contact / Lead', 'When a new lead or contact is created', 'contacts', 1),
  ('contact_stage_change', 'Pipeline Stage Change', 'When a contact moves to a new pipeline stage', 'contacts', 2),
  ('form_submission', 'Form Submission', 'When a public form is submitted', 'contacts', 3),
  ('payment_received', 'Payment Received', 'When a client payment is recorded', 'financials', 10),
  ('invoice_overdue', 'Invoice Overdue', 'When an invoice passes its due date', 'financials', 11),
  ('new_email', 'Inbound Email', 'When a new email is received in your synced inbox', 'communications', 20),
  ('new_sms', 'Inbound SMS', 'When a new text message is received', 'communications', 21),
  ('incoming_call', 'Incoming Call', 'When an incoming phone call is received', 'communications', 22),
  ('chat_message', 'Chat Message', 'When a client sends a chat message', 'communications', 23),
  ('event_upcoming', 'Upcoming Event', 'When an event is approaching (24h before)', 'events', 30),
  ('event_completed', 'Event Completed', 'When an event is marked as completed', 'events', 31),
  ('todo_due', 'Task Due', 'When a to-do item reaches its due date', 'tasks', 40),
  ('todo_assigned', 'Task Assigned', 'When a to-do is assigned to you', 'tasks', 41),
  ('booking_link_completed', 'Booking Completed', 'When a client completes a booking link', 'events', 32),
  ('agreement_signed', 'Agreement Signed', 'When a client signs an agreement', 'events', 33),
  ('team_member_joined', 'Team Member Joined', 'When a new team member accepts an invite', 'general', 50);

-- Per-user alert preferences
CREATE TABLE public.alert_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_key text NOT NULL REFERENCES public.alert_actions(key) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'instant' CHECK (mode IN ('instant', 'daily', 'off')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, action_key)
);

ALTER TABLE public.alert_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own preferences"
  ON public.alert_preferences FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can insert own preferences"
  ON public.alert_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own preferences"
  ON public.alert_preferences FOR UPDATE TO authenticated
  USING (user_id = auth.uid());

CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.alert_preferences
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
