
CREATE TRIGGER on_contact_tag_added_trigger_flows
  AFTER INSERT ON public.contact_tags
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_flow_processing();
