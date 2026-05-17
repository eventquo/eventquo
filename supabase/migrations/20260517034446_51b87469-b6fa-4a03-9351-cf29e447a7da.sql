
-- Restrict invite roles at the DB level
ALTER TABLE public.admin_invites
  DROP CONSTRAINT IF EXISTS admin_invites_invite_role_check;
ALTER TABLE public.admin_invites
  ADD CONSTRAINT admin_invites_invite_role_check
  CHECK (invite_role IN ('admin', 'staff'));

-- Tighten anonymous appointment inserts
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
);

-- Tighten anonymous referral click inserts
DROP POLICY IF EXISTS "Allow click tracking inserts" ON public.referral_link_clicks;
CREATE POLICY "Allow click tracking inserts"
ON public.referral_link_clicks
FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.referrers r
    WHERE r.id = referral_link_clicks.referrer_id
      AND r.referral_code = referral_link_clicks.referral_code
      AND r.status = 'active'
  )
);
