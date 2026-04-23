
-- 1. Definitions table (global catalog)
CREATE TABLE public.system_email_definitions (
  key text PRIMARY KEY,
  category text NOT NULL,
  label text NOT NULL,
  description text,
  default_subject text NOT NULL,
  default_body_html text NOT NULL,
  available_tokens jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.system_email_definitions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read system email definitions"
  ON public.system_email_definitions
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Super admins can manage system email definitions"
  ON public.system_email_definitions
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE TRIGGER trg_system_email_definitions_updated_at
  BEFORE UPDATE ON public.system_email_definitions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Per-org overrides table
CREATE TABLE public.system_email_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email_key text NOT NULL REFERENCES public.system_email_definitions(key) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  subject text,
  body_html text,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, email_key)
);

CREATE INDEX idx_system_email_settings_org_id ON public.system_email_settings(org_id);
CREATE INDEX idx_system_email_settings_email_key ON public.system_email_settings(email_key);

ALTER TABLE public.system_email_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins can view their org's system email settings"
  ON public.system_email_settings
  FOR SELECT
  TO authenticated
  USING (org_id = public.get_user_org_id() OR public.is_super_admin());

CREATE POLICY "Org admins can insert their org's system email settings"
  ON public.system_email_settings
  FOR INSERT
  TO authenticated
  WITH CHECK ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "Org admins can update their org's system email settings"
  ON public.system_email_settings
  FOR UPDATE
  TO authenticated
  USING ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "Org admins can delete their org's system email settings"
  ON public.system_email_settings
  FOR DELETE
  TO authenticated
  USING ((org_id = public.get_user_org_id() AND public.is_admin()) OR public.is_super_admin());

CREATE TRIGGER trg_system_email_settings_updated_at
  BEFORE UPDATE ON public.system_email_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Seed default definitions
INSERT INTO public.system_email_definitions (key, category, label, description, default_subject, default_body_html, available_tokens, sort_order) VALUES

-- CLIENT PORTAL
('portal_invite', 'portal', 'Portal Invite (new client)', 'Sent when an admin invites a new client to access their portal.',
 'You''re invited to {{org_name}}''s client portal',
 '<p>Hi {{client_first_name}},</p><p>{{org_name}} has invited you to access your private client portal where you can view your events, invoices, and more.</p><p><a href="{{action_link}}">Access your portal</a></p><p>Looking forward to working with you!</p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"client_full_name","description":"Client''s full name"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the client portal"}]'::jsonb,
 10),

('portal_reminder', 'portal', 'Portal Access Reminder', 'Sent when an admin re-sends portal access to an existing client.',
 'Reminder: Access your {{org_name}} portal',
 '<p>Hi {{client_first_name}},</p><p>This is a reminder that your client portal with {{org_name}} is ready. You can sign in anytime to view your events and invoices.</p><p><a href="{{action_link}}">Sign in to your portal</a></p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the client portal"}]'::jsonb,
 20),

('event_added', 'portal', 'Added to Event', 'Sent when a client is added to an existing event.',
 'You''ve been added to "{{trip_name}}"',
 '<p>Hi {{client_first_name}},</p><p>{{org_name}} has added you to the event <strong>{{trip_name}}</strong>. You can now view all event details from your client portal.</p><p><a href="{{action_link}}">View event</a></p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"trip_name","description":"Event name"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the event"}]'::jsonb,
 30),

-- INVOICES
('invoice_created', 'invoices', 'Invoice Created', 'Sent when a new invoice is issued to a client.',
 'New Invoice: {{amount}} — {{org_name}}',
 '<p>Hi {{client_first_name}},</p><p>A new invoice has been created for your account.</p><p><strong>Amount Due:</strong> {{amount}}<br/><strong>Due Date:</strong> {{due_date}}</p><p>You can view and pay this invoice directly from your client portal.</p><p><a href="{{action_link}}">View &amp; Pay Invoice</a></p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"amount","description":"Invoice amount (formatted)"},{"key":"due_date","description":"Invoice due date"},{"key":"trip_name","description":"Event name (if linked)"},{"key":"package_type","description":"Invoice description"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the invoice"}]'::jsonb,
 40),

('invoice_due_reminder', 'invoices', 'Invoice Due Reminder', 'Sent 3 days before an invoice''s due date.',
 'Reminder: Invoice {{amount}} due {{due_date}}',
 '<p>Hi {{client_first_name}},</p><p>This is a friendly reminder that your invoice of <strong>{{amount}}</strong> is due on <strong>{{due_date}}</strong>.</p><p><a href="{{action_link}}">View &amp; Pay Invoice</a></p><p>Thank you!</p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"amount","description":"Invoice amount"},{"key":"due_date","description":"Invoice due date"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the invoice"}]'::jsonb,
 50),

('invoice_overdue', 'invoices', 'Invoice Overdue', 'Sent the day after an invoice''s due date if unpaid.',
 'Overdue: Invoice {{amount}}',
 '<p>Hi {{client_first_name}},</p><p>Your invoice of <strong>{{amount}}</strong> was due on <strong>{{due_date}}</strong> and is now overdue. Please settle this at your earliest convenience.</p><p><a href="{{action_link}}">View &amp; Pay Invoice</a></p><p>If you have questions, please reach out.</p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"amount","description":"Invoice amount"},{"key":"due_date","description":"Original due date"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the invoice"}]'::jsonb,
 60),

('payment_received_receipt', 'invoices', 'Payment Received Receipt', 'Sent to the client when a payment is recorded.',
 'Payment received: {{amount}} — {{org_name}}',
 '<p>Hi {{client_first_name}},</p><p>We''ve received your payment of <strong>{{amount}}</strong>. Thank you!</p><p><a href="{{action_link}}">View receipt</a></p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"amount","description":"Payment amount"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the receipt"}]'::jsonb,
 70),

-- BOOKINGS
('booking_link_sent', 'bookings', 'Booking Link Sent', 'Sent when a planner sends a client a booking link.',
 'Action required: Complete your booking with {{org_name}}',
 '<p>Hi {{client_first_name}},</p><p>{{org_name}} has sent you a booking link to confirm your event details, sign your agreement, and submit payment.</p><p><a href="{{action_link}}">Complete booking</a></p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the booking"}]'::jsonb,
 80),

('booking_link_reminder', 'bookings', 'Booking Reminder', 'Sent if a booking link hasn''t been opened after 3 days.',
 'Reminder: Your booking link from {{org_name}}',
 '<p>Hi {{client_first_name}},</p><p>Just a quick reminder — your booking link from {{org_name}} is still waiting for you.</p><p><a href="{{action_link}}">Complete booking</a></p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the booking"}]'::jsonb,
 90),

('agreement_signed', 'bookings', 'Agreement Signed Confirmation', 'Sent when a client successfully signs an agreement.',
 'Agreement signed — {{org_name}}',
 '<p>Hi {{client_first_name}},</p><p>Thank you for signing your agreement with {{org_name}}. A copy is available in your client portal for your records.</p><p><a href="{{action_link}}">View signed agreement</a></p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the agreement"}]'::jsonb,
 100),

-- FORMS
('form_fill_requested', 'forms', 'Form Fill Requested', 'Sent when a planner requests a client fills out a form.',
 'Please complete: {{form_name}}',
 '<p>Hi {{client_first_name}},</p><p>{{org_name}} has requested that you complete the following form: <strong>{{form_name}}</strong>.</p><p><a href="{{action_link}}">Fill out form</a></p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"form_name","description":"Name of the form"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the form"}]'::jsonb,
 110),

('form_submission_receipt', 'forms', 'Form Submission Receipt', 'Sent when a client submits a form.',
 'We received your submission: {{form_name}}',
 '<p>Hi {{client_first_name}},</p><p>Thank you for submitting <strong>{{form_name}}</strong>. We''ve received your responses and will follow up shortly.</p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"form_name","description":"Name of the form"},{"key":"org_name","description":"Your organization name"}]'::jsonb,
 120),

-- ITINERARY
('itinerary_ready', 'itinerary', 'Itinerary Ready', 'Sent when an event itinerary is marked complete.',
 'Your itinerary for "{{trip_name}}" is ready',
 '<p>Hi {{client_first_name}},</p><p>Your itinerary for <strong>{{trip_name}}</strong> has been finalized and is now available to view.</p><p><a href="{{action_link}}">View itinerary</a></p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"trip_name","description":"Event name"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the itinerary"}]'::jsonb,
 130),

-- VENDORS
('vendor_invite', 'vendors', 'Vendor Invite', 'Sent when a planner invites a vendor to join the platform.',
 'You''ve been invited by {{org_name}}',
 '<p>Hi {{vendor_name}},</p><p>{{org_name}} has invited you to collaborate on their events platform. Accept the invite to access your vendor portal.</p><p><a href="{{action_link}}">Accept invite</a></p>',
 '[{"key":"vendor_name","description":"Vendor name"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to accept the invite"}]'::jsonb,
 140),

('vendor_event_assigned', 'vendors', 'Vendor Assigned to Event', 'Sent when a vendor is assigned to an event.',
 'You''ve been assigned to "{{trip_name}}"',
 '<p>Hi {{vendor_name}},</p><p>{{org_name}} has assigned you to <strong>{{trip_name}}</strong>. View the event details from your vendor portal.</p><p><a href="{{action_link}}">View event</a></p>',
 '[{"key":"vendor_name","description":"Vendor name"},{"key":"trip_name","description":"Event name"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the event"}]'::jsonb,
 150),

-- TEAM
('team_invite', 'team', 'Team Member Invite', 'Sent when an admin invites a staff or admin team member.',
 'Join {{org_name}} on EventQuo',
 '<p>Hi,</p><p>You''ve been invited to join <strong>{{org_name}}</strong> on EventQuo as a {{invite_role}}.</p><p><a href="{{action_link}}">Accept invite</a></p>',
 '[{"key":"invite_role","description":"Role (admin or staff)"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to accept the invite"}]'::jsonb,
 160),

-- CHAT
('chat_message_to_client', 'chat', 'New Chat Message (to client)', 'Sent when an admin replies to a client via the chat widget.',
 'New message from {{org_name}}',
 '<p>Hi {{client_first_name}},</p><p>You have a new message from {{org_name}}:</p><blockquote>{{message_preview}}</blockquote><p><a href="{{action_link}}">Reply in your portal</a></p>',
 '[{"key":"client_first_name","description":"Client''s first name"},{"key":"message_preview","description":"Snippet of the message"},{"key":"org_name","description":"Your organization name"},{"key":"action_link","description":"Link to the chat"}]'::jsonb,
 170);
