UPDATE public.persona_presets
SET sidebar_config = sidebar_config || ARRAY['newsletters']::text[]
WHERE NOT (sidebar_config @> ARRAY['newsletters']::text[]);

UPDATE public.org_persona
SET custom_sidebar = custom_sidebar || ARRAY['newsletters']::text[]
WHERE array_length(custom_sidebar, 1) > 0
  AND NOT (custom_sidebar @> ARRAY['newsletters']::text[]);