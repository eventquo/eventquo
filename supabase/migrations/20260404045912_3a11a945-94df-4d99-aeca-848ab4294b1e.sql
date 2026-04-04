INSERT INTO public.persona_presets (name, description, icon, color, enabled_modules, enabled_event_tabs, sidebar_config, hidden_event_cards, is_system)
VALUES
  ('Wedding Planner', 'Full-service wedding and event planning with budgets, vendors, seating, and itineraries.', 'calendar-heart', '#e57399',
   ARRAY['events','vendors','task_flows','todos','staff','expenses','rentals'],
   ARRAY['details','todos','guests','floorplans','itinerary','approvals'],
   ARRAY['dashboard','todos','conversations','clients','vendors','events','task_flows','staff','rentals','forms','payments'],
   ARRAY[]::text[], true),

  ('Photographer', 'Photography-focused workflow with shot lists, galleries, and client approvals.', 'camera', '#60a5fa',
   ARRAY['events','vendors','task_flows','todos'],
   ARRAY['details','todos','shot_list','gallery','approvals'],
   ARRAY['dashboard','todos','conversations','clients','events','task_flows','forms','payments'],
   ARRAY['budget']::text[], true),

  ('DJ / Entertainer', 'Streamlined for DJs, bands, and entertainers — events, contacts, and accounting.', 'music', '#a78bfa',
   ARRAY['events','todos'],
   ARRAY['details','todos','itinerary'],
   ARRAY['dashboard','todos','conversations','clients','events','forms','payments'],
   ARRAY['budget']::text[], true),

  ('Venue', 'Venue management with rentals, floor plans, staff scheduling, and guest lists.', 'building-2', '#f59e0b',
   ARRAY['events','vendors','todos','staff','rentals'],
   ARRAY['details','todos','guests','floorplans'],
   ARRAY['dashboard','todos','conversations','clients','vendors','events','staff','rentals','forms','payments'],
   ARRAY[]::text[], true)
ON CONFLICT DO NOTHING;