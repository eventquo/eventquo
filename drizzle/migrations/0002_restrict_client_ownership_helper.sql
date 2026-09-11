REVOKE ALL ON FUNCTION public.client_owns_client_record(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.client_owns_client_record(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.client_owns_client_record(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.client_owns_client_record(uuid) TO service_role;