-- Delete duplicates, keeping the latest row per name
DELETE FROM public.persona_presets
WHERE is_system = true
  AND id NOT IN (
    SELECT DISTINCT ON (name) id
    FROM public.persona_presets
    WHERE is_system = true
    ORDER BY name, updated_at DESC
  );

-- Add unique constraint to prevent future duplicates
CREATE UNIQUE INDEX idx_persona_presets_system_name ON public.persona_presets (name) WHERE is_system = true;