REVOKE EXECUTE ON FUNCTION public.rsvp_lookup(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rsvp_lookup(uuid, text) TO service_role;
COMMENT ON FUNCTION public.rsvp_lookup(uuid, text) IS 'Server-only RSVP guest matching by exact event ID and email; public requests must use the rsvp-lookup edge function.';