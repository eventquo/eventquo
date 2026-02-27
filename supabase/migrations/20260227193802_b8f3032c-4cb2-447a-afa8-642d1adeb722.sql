
-- Support messages between admin and super_admin
CREATE TABLE public.support_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('admin', 'super_admin')),
  content TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own org support messages"
ON public.support_messages FOR ALL
USING (
  (is_admin() AND org_id = get_user_org_id())
  OR is_super_admin()
);

-- Enable realtime for support messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;

-- Widget configs per org
CREATE TABLE public.widget_configs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE UNIQUE,
  primary_color TEXT NOT NULL DEFAULT '#c9a96e',
  icon_type TEXT NOT NULL DEFAULT 'message-circle',
  position TEXT NOT NULL DEFAULT 'bottom-right',
  welcome_message TEXT NOT NULL DEFAULT 'Hi! How can we help you?',
  custom_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.widget_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own widget config"
ON public.widget_configs FOR ALL
USING (
  (is_admin() AND org_id = get_user_org_id())
  OR is_super_admin()
);

-- Allow public read of widget config (embed script needs it)
CREATE POLICY "Anyone can read widget configs"
ON public.widget_configs FOR SELECT
USING (true);

CREATE TRIGGER update_widget_configs_updated_at
BEFORE UPDATE ON public.widget_configs
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
