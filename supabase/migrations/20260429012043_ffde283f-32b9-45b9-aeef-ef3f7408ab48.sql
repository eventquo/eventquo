-- 1. Agreements: planner approval + audit trail
ALTER TABLE public.agreements
  ADD COLUMN IF NOT EXISTS audit_trail jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_planner_approved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS planner_signed_at timestamptz,
  ADD COLUMN IF NOT EXISTS planner_signature_data text,
  ADD COLUMN IF NOT EXISTS planner_signer_id uuid;

CREATE INDEX IF NOT EXISTS idx_agreements_pending_planner
  ON public.agreements (org_id, is_planner_approved)
  WHERE status = 'signed' AND is_planner_approved = false;

-- 2. Booking links: signing state
ALTER TABLE public.booking_links
  ADD COLUMN IF NOT EXISTS signing_state text NOT NULL DEFAULT 'pending';

-- 3. System email definitions for the new flows
INSERT INTO public.system_email_definitions
  (key, category, label, description, default_subject, default_body_html, available_tokens, sort_order)
VALUES
  (
    'etransfer_anticipated',
    'booking',
    'Anticipate eTransfer payment',
    'Sent to the planner when a client selects eTransfer in the booking wizard.',
    'Anticipate eTransfer payment from {{client_name}}',
    '<p>Hi {{planner_first_name}},</p><p><strong>{{client_name}}</strong> has completed their booking for <strong>{{event_name}}</strong> and selected <strong>eTransfer</strong> as their payment method.</p><p>They have indicated they will send the payment of <strong>{{amount}}</strong> on <strong>{{etransfer_date}}</strong>.</p><p>Please watch for the incoming eTransfer and mark the invoice as paid once received.</p>',
    '["planner_first_name","client_name","event_name","amount","etransfer_date","event_link"]'::jsonb,
    100
  ),
  (
    'agreement_your_turn',
    'booking',
    'Your turn to sign the agreement',
    'Sent to the next signer in line after the previous signer completes their part.',
    'It''s your turn to sign — {{event_name}}',
    '<p>Hi {{signer_first_name}},</p><p><strong>{{previous_signer_name}}</strong> has just signed the agreement for <strong>{{event_name}}</strong>. It is now your turn to review and sign.</p><p style="margin: 24px 0;"><a href="{{sign_link}}" style="display:inline-block;padding:12px 24px;background:#131919;color:#e2dad4;text-decoration:none;border-radius:8px;font-weight:600">Review &amp; Sign</a></p><p>This link is unique to you — please do not share it.</p>',
    '["signer_first_name","previous_signer_name","event_name","sign_link"]'::jsonb,
    101
  ),
  (
    'agreement_awaiting_approval',
    'booking',
    'Agreement awaiting your signature',
    'Sent to the planner when all client signers have signed and the planner counter-signature is needed.',
    'Counter-signature needed — {{event_name}}',
    '<p>Hi {{planner_first_name}},</p><p>All signers have signed the agreement for <strong>{{event_name}}</strong>. Your counter-signature is needed to fully execute the contract.</p><p style="margin: 24px 0;"><a href="{{review_link}}" style="display:inline-block;padding:12px 24px;background:#131919;color:#e2dad4;text-decoration:none;border-radius:8px;font-weight:600">Review &amp; Sign</a></p>',
    '["planner_first_name","event_name","client_name","review_link"]'::jsonb,
    102
  ),
  (
    'agreement_fully_executed',
    'booking',
    'Agreement fully executed',
    'Sent to all signers and the planner once the planner counter-signs.',
    'Fully executed — {{event_name}} agreement',
    '<p>Hi {{recipient_first_name}},</p><p>The agreement for <strong>{{event_name}}</strong> has been signed by all parties and is now <strong>fully executed</strong>.</p><p>A complete audit trail (including timestamps, IP addresses, and signed copies) is available on file.</p>',
    '["recipient_first_name","event_name","client_name"]'::jsonb,
    103
  )
ON CONFLICT (key) DO NOTHING;