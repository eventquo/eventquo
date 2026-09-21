UPDATE public.persona_presets
SET enabled_modules = array_append(enabled_modules, 'newsletters')
WHERE is_system = true
  AND NOT (enabled_modules @> ARRAY['newsletters']::text[]);

UPDATE public.org_persona
SET custom_modules = array_append(custom_modules, 'newsletters')
WHERE array_length(custom_modules, 1) > 0
  AND NOT (custom_modules @> ARRAY['newsletters']::text[]);