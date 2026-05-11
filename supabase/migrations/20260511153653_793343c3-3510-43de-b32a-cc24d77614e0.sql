ALTER TABLE public.event_guests
  ADD COLUMN IF NOT EXISTS party_size integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS party_members jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.event_guests
  ADD CONSTRAINT event_guests_party_size_check CHECK (party_size >= 1);