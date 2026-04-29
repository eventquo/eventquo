-- Link booking_link to its created agreement (one-to-one) so we can update audit trail across signers
ALTER TABLE public.booking_links
  ADD COLUMN IF NOT EXISTS agreement_id uuid REFERENCES public.agreements(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_booking_links_agreement_id ON public.booking_links(agreement_id);

-- Allow planner counter-signature update via a dedicated policy (admin only, own org)
-- (existing "Admins manage org agreements" policy already covers UPDATE; this is a no-op confirmation)
