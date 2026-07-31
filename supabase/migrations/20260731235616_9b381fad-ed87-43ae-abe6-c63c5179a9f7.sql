-- 1. Brand identities: remove public/anon read across all orgs
DROP POLICY IF EXISTS "Public can read brand identities" ON public.org_brand_identities;

CREATE POLICY "Org members read their brand identities"
ON public.org_brand_identities
FOR SELECT
TO authenticated
USING (org_id = public.get_user_org_id() OR public.user_is_admin_of_org(auth.uid(), org_id) OR public.is_super_admin());

REVOKE ALL ON public.org_brand_identities FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_brand_identities TO authenticated;
GRANT ALL ON public.org_brand_identities TO service_role;

-- 2. Agreements: prevent clients from editing agreement content while signing
CREATE OR REPLACE FUNCTION public.protect_agreement_body()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_super_admin() OR (public.is_admin() AND NEW.org_id = public.get_user_org_id()) THEN
    RETURN NEW;
  END IF;

  -- Non-admin (client signer) updates may only set signing fields
  NEW.body := OLD.body;
  NEW.title := OLD.title;
  NEW.org_id := OLD.org_id;
  NEW.trip_id := OLD.trip_id;
  NEW.is_planner_approved := OLD.is_planner_approved;
  NEW.planner_signature_data := OLD.planner_signature_data;
  NEW.planner_signed_at := OLD.planner_signed_at;
  NEW.planner_signer_id := OLD.planner_signer_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_agreement_body_trg ON public.agreements;
CREATE TRIGGER protect_agreement_body_trg
BEFORE UPDATE ON public.agreements
FOR EACH ROW EXECUTE FUNCTION public.protect_agreement_body();

-- 3. Appointments: keep public booking inserts, but make sure anonymous
-- visitors can never read appointment data back and cannot self-approve.
REVOKE SELECT, UPDATE, DELETE ON public.appointments FROM anon;
GRANT INSERT ON public.appointments TO anon;

DROP POLICY IF EXISTS "Public can book appointments" ON public.appointments;
CREATE POLICY "Public can book appointments"
ON public.appointments
FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.booking_pages bp
    WHERE bp.id = appointments.booking_page_id
      AND bp.is_active = true
      AND bp.org_id = appointments.org_id
      AND bp.user_id = appointments.host_user_id
  )
  AND status IN ('pending', 'scheduled', 'confirmed')
);