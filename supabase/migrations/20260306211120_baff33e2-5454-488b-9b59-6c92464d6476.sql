-- Block ALL direct client access to org_stripe_keys (contains secret keys)
-- Only the service role (edge functions) should access this table directly

-- Policy: Deny all direct SELECT (secret key must never be readable from client)
CREATE POLICY "No direct read access"
  ON public.org_stripe_keys
  FOR SELECT
  TO authenticated, anon
  USING (false);

-- Policy: Deny all direct INSERT from client
CREATE POLICY "No direct insert access"
  ON public.org_stripe_keys
  FOR INSERT
  TO authenticated, anon
  WITH CHECK (false);

-- Policy: Deny all direct UPDATE from client  
CREATE POLICY "No direct update access"
  ON public.org_stripe_keys
  FOR UPDATE
  TO authenticated, anon
  USING (false);

-- Policy: Deny all direct DELETE from client
CREATE POLICY "No direct delete access"
  ON public.org_stripe_keys
  FOR DELETE
  TO authenticated, anon
  USING (false);