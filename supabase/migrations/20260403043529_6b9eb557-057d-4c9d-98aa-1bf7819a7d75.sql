ALTER TYPE public.flow_action_type ADD VALUE IF NOT EXISTS 'remove_tag';
ALTER TYPE public.flow_action_type ADD VALUE IF NOT EXISTS 'change_lead_type';
ALTER TYPE public.flow_action_type ADD VALUE IF NOT EXISTS 'change_pipeline_stage';
ALTER TYPE public.flow_action_type ADD VALUE IF NOT EXISTS 'send_push';
ALTER TYPE public.flow_action_type ADD VALUE IF NOT EXISTS 'assign_member';
ALTER TYPE public.flow_action_type ADD VALUE IF NOT EXISTS 'add_note';
ALTER TYPE public.flow_action_type ADD VALUE IF NOT EXISTS 'create_event';
ALTER TYPE public.flow_action_type ADD VALUE IF NOT EXISTS 'send_booking_link';