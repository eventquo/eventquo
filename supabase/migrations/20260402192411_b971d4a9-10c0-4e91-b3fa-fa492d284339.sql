
-- Add trigger_type text column to flows table for the new categorized trigger system
ALTER TABLE public.flows ADD COLUMN IF NOT EXISTS trigger_type text;

-- Update existing enums to support new entity types
ALTER TYPE public.flow_trigger_entity ADD VALUE IF NOT EXISTS 'payment';
ALTER TYPE public.flow_trigger_entity ADD VALUE IF NOT EXISTS 'form_submission';
ALTER TYPE public.flow_trigger_entity ADD VALUE IF NOT EXISTS 'task';
ALTER TYPE public.flow_trigger_entity ADD VALUE IF NOT EXISTS 'client_portal';
ALTER TYPE public.flow_trigger_entity ADD VALUE IF NOT EXISTS 'form';
ALTER TYPE public.flow_trigger_entity ADD VALUE IF NOT EXISTS 'system';

-- Update trigger_event enum with new event types
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'date_reached';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'type_changed';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'call_missed';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'payment_created';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'payment_paid';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'form_submitted';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'pipeline_changed';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'assigned';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'review_submitted';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'doc_expiring';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'days_before';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'days_after';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'date_changed';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'status_changed';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'contact_added';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'vendor_added';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'todo_due';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'completed';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'message_received';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'guest_list_updated';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'rsvp_received';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'seating_updated';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'file_uploaded';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'agreement_signed';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'proof_approved';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'proof_rejected';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'invoice_created';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'payment_received';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'invoice_overdue';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'installment_due';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'webhook_received';
ALTER TYPE public.flow_trigger_event ADD VALUE IF NOT EXISTS 'scheduled_timer';
