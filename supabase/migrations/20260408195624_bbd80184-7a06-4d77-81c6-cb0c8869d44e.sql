CREATE INDEX IF NOT EXISTS idx_trips_org_id ON public.trips (org_id);
CREATE INDEX IF NOT EXISTS idx_contact_tags_tag_id ON public.contact_tags (tag_id);
CREATE INDEX IF NOT EXISTS idx_flow_enrollments_entity_type ON public.flow_enrollments (entity_type, entity_id);