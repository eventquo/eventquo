
-- =====================================================
-- 1) Fix privilege escalation on user_roles
-- =====================================================
DROP POLICY IF EXISTS "Admins manage org roles" ON public.user_roles;

-- Super admins: full control
CREATE POLICY "Super admins manage all roles"
ON public.user_roles
FOR ALL
TO authenticated
USING (public.is_super_admin())
WITH CHECK (public.is_super_admin());

-- Org admins: can manage roles WITHIN their org, but NEVER assign 'admin' or 'super_admin'
CREATE POLICY "Org admins manage non-elevated org roles"
ON public.user_roles
FOR ALL
TO authenticated
USING (
  public.is_admin()
  AND org_id = public.get_user_org_id()
  AND role NOT IN ('admin'::app_role, 'super_admin'::app_role)
)
WITH CHECK (
  public.is_admin()
  AND org_id = public.get_user_org_id()
  AND role NOT IN ('admin'::app_role, 'super_admin'::app_role)
);

-- =====================================================
-- 2) Make comm-attachments bucket private
-- =====================================================
UPDATE storage.buckets SET public = false WHERE id = 'comm-attachments';

-- =====================================================
-- 3) Set search_path on functions missing it
-- =====================================================
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = public;
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public;

-- =====================================================
-- 4) Lock down internal SECURITY DEFINER functions
--    Revoke EXECUTE from anon/authenticated; keep service_role.
-- =====================================================
DO $$
DECLARE
  fn_signature text;
  internal_fns text[] := ARRAY[
    'public.invoke_edge_function(text, jsonb)',
    'public.enqueue_email(text, jsonb)',
    'public.delete_email(text, bigint)',
    'public.read_email_batch(text, integer, integer)',
    'public.move_to_dlq(text, text, bigint, jsonb)',
    'public.notify_new_email()',
    'public.notify_payment_received()',
    'public.notify_new_contact()',
    'public.handle_new_user()',
    'public.set_org_id()',
    'public.set_org_inbound_id()',
    'public.set_vendor_contact_org_id()',
    'public.sync_client_user_id()',
    'public.validate_profile_status()',
    'public.recalc_rental_order_total()',
    'public.cleanup_contact_flow_enrollments()',
    'public.prevent_system_list_delete()',
    'public.trigger_flow_processing()',
    'public.trigger_flow_processing_type_changed()',
    'public.update_updated_at_column()',
    'public.generate_inbound_id()',
    'public.claim_batch_recipients(uuid, integer)',
    'public.increment_beta_bug_count(uuid)'
  ];
BEGIN
  FOREACH fn_signature IN ARRAY internal_fns LOOP
    BEGIN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn_signature);
    EXCEPTION WHEN undefined_function THEN
      NULL; -- skip if signature not found
    END;
  END LOOP;
END $$;
