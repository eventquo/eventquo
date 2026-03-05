
CREATE TRIGGER set_tags_org_id
  BEFORE INSERT ON public.tags
  FOR EACH ROW EXECUTE FUNCTION set_org_id();
