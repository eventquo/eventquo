
-- Technical Rider
CREATE TABLE public.dj_technical_rider (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
  org_id UUID REFERENCES public.organizations(id),
  power_source_notes TEXT,
  rig_configuration TEXT NOT NULL DEFAULT 'standard',
  load_in_access TEXT,
  db_limit INTEGER,
  hard_stop_time TIME,
  sound_restriction_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(trip_id)
);
ALTER TABLE public.dj_technical_rider ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER update_dj_technical_rider_updated_at BEFORE UPDATE ON public.dj_technical_rider FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE POLICY "Admins manage own org rider" ON public.dj_technical_rider FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
CREATE POLICY "Staff can view rider" ON public.dj_technical_rider FOR SELECT TO authenticated USING (public.staff_has_trip_access(trip_id));

-- Music Tracks
CREATE TABLE public.dj_music_tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
  org_id UUID REFERENCES public.organizations(id),
  title TEXT NOT NULL,
  artist TEXT,
  category TEXT NOT NULL DEFAULT 'must_play',
  genre_tag TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.dj_music_tracks ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER update_dj_music_tracks_updated_at BEFORE UPDATE ON public.dj_music_tracks FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE POLICY "Admins manage own org tracks" ON public.dj_music_tracks FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
CREATE POLICY "Staff can view tracks" ON public.dj_music_tracks FOR SELECT TO authenticated USING (public.staff_has_trip_access(trip_id));

-- Emcee Entries
CREATE TABLE public.dj_emcee_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
  org_id UUID REFERENCES public.organizations(id),
  person_name TEXT NOT NULL,
  phonetic TEXT,
  announcement_cue TEXT,
  block_id UUID REFERENCES public.itinerary_blocks(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_key_phrase BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.dj_emcee_entries ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER update_dj_emcee_entries_updated_at BEFORE UPDATE ON public.dj_emcee_entries FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE POLICY "Admins manage own org emcee" ON public.dj_emcee_entries FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
CREATE POLICY "Staff can view emcee" ON public.dj_emcee_entries FOR SELECT TO authenticated USING (public.staff_has_trip_access(trip_id));

-- Performance Cues
CREATE TABLE public.dj_performance_cues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID REFERENCES public.trips(id) ON DELETE CASCADE NOT NULL,
  org_id UUID REFERENCES public.organizations(id),
  cue_type TEXT NOT NULL DEFAULT 'transition',
  title TEXT NOT NULL,
  description TEXT,
  linked_song TEXT,
  song_start_time TEXT,
  block_id UUID REFERENCES public.itinerary_blocks(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.dj_performance_cues ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER update_dj_performance_cues_updated_at BEFORE UPDATE ON public.dj_performance_cues FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE POLICY "Admins manage own org cues" ON public.dj_performance_cues FOR ALL TO authenticated USING (org_id = public.get_user_org_id()) WITH CHECK (org_id = public.get_user_org_id());
CREATE POLICY "Staff can view cues" ON public.dj_performance_cues FOR SELECT TO authenticated USING (public.staff_has_trip_access(trip_id));

-- Add set_org_id triggers
CREATE TRIGGER set_dj_technical_rider_org_id BEFORE INSERT ON public.dj_technical_rider FOR EACH ROW EXECUTE FUNCTION set_org_id();
CREATE TRIGGER set_dj_music_tracks_org_id BEFORE INSERT ON public.dj_music_tracks FOR EACH ROW EXECUTE FUNCTION set_org_id();
CREATE TRIGGER set_dj_emcee_entries_org_id BEFORE INSERT ON public.dj_emcee_entries FOR EACH ROW EXECUTE FUNCTION set_org_id();
CREATE TRIGGER set_dj_performance_cues_org_id BEFORE INSERT ON public.dj_performance_cues FOR EACH ROW EXECUTE FUNCTION set_org_id();
