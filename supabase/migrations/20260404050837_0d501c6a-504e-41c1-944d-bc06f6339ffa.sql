UPDATE public.persona_presets
SET enabled_event_tabs = ARRAY['details','itinerary','shot_list','gallery','approvals']
WHERE name = 'Photographer' AND is_system = true;