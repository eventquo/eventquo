
ALTER TABLE public.persona_presets ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;

INSERT INTO public.persona_presets (id, name, description, icon, color, enabled_modules, enabled_event_tabs, sidebar_config, hidden_event_cards, is_system, is_hidden)
VALUES (
  gen_random_uuid(),
  'Paradigm',
  'Streamlined CRM mode focused on contacts, tasks, appointments, and forms.',
  'building-2',
  'hsl(220 70% 50%)',
  ARRAY['todos', 'appointments', 'task_flows'],
  ARRAY['details'],
  ARRAY['dashboard', 'todos', 'conversations', 'clients', 'appointments', 'task_flows', 'forms'],
  ARRAY[]::text[],
  true,
  true
);
