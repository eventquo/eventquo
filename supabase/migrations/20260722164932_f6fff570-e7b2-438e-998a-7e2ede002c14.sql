INSERT INTO public.persona_presets (name, description, icon, color, enabled_modules, enabled_event_tabs, sidebar_config, hidden_event_cards, is_system, is_hidden)
VALUES (
  'CoachQuo',
  'Coaching workflow for 1:1 sessions, client action items, intake forms, and packages.',
  'graduation-cap',
  '#10b981',
  ARRAY['events','todos','appointments','task_flows'],
  ARRAY['details','todos','itinerary'],
  ARRAY['dashboard','todos','conversations','clients','appointments','task_flows','forms','payments'],
  ARRAY['event_budget','event_vendors'],
  true,
  false
)
ON CONFLICT DO NOTHING;