
-- Persona presets table (system-level presets + org custom ones)
CREATE TABLE public.persona_presets (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT NOT NULL DEFAULT 'user',
  color TEXT NOT NULL DEFAULT '#6366f1',
  enabled_modules TEXT[] NOT NULL DEFAULT '{}',
  enabled_event_tabs TEXT[] NOT NULL DEFAULT '{}',
  sidebar_config TEXT[] NOT NULL DEFAULT '{}',
  hidden_event_cards TEXT[] NOT NULL DEFAULT '{}',
  is_system BOOLEAN NOT NULL DEFAULT false,
  org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Org persona selection (which persona an org uses)
CREATE TABLE public.org_persona (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE UNIQUE,
  preset_id UUID REFERENCES public.persona_presets(id) ON DELETE SET NULL,
  is_custom BOOLEAN NOT NULL DEFAULT false,
  custom_modules TEXT[] NOT NULL DEFAULT '{}',
  custom_event_tabs TEXT[] NOT NULL DEFAULT '{}',
  custom_sidebar TEXT[] NOT NULL DEFAULT '{}',
  custom_hidden_cards TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.persona_presets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_persona ENABLE ROW LEVEL SECURITY;

-- Persona presets: anyone can read system presets, admins can read/write their org presets
CREATE POLICY "Anyone can read system presets"
  ON public.persona_presets FOR SELECT
  USING (is_system = true);

CREATE POLICY "Admins can read own org presets"
  ON public.persona_presets FOR SELECT
  TO authenticated
  USING (org_id = public.get_user_org_id());

CREATE POLICY "Admins can manage own org presets"
  ON public.persona_presets FOR ALL
  TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Org persona: admins can read/write their own org
CREATE POLICY "Admins can read own org persona"
  ON public.org_persona FOR SELECT
  TO authenticated
  USING (org_id = public.get_user_org_id());

CREATE POLICY "Admins can manage own org persona"
  ON public.org_persona FOR ALL
  TO authenticated
  USING (org_id = public.get_user_org_id())
  WITH CHECK (org_id = public.get_user_org_id());

-- Triggers
CREATE TRIGGER update_persona_presets_updated_at BEFORE UPDATE ON public.persona_presets FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_org_persona_updated_at BEFORE UPDATE ON public.org_persona FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
