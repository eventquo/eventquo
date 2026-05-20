CREATE OR REPLACE FUNCTION public.get_proposal_by_token(_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_proposal jsonb;
  v_items jsonb;
  v_org jsonb;
BEGIN
  SELECT to_jsonb(p) INTO v_proposal
  FROM (
    SELECT id, org_id, title, status, cover_note, terms, currency,
           subtotal, tax_rate, total, expires_at, sent_at, viewed_at,
           approved_at, declined_at, approved_by_name, contact_id
    FROM public.proposals WHERE public_token = _token
  ) p;

  IF v_proposal IS NULL THEN RETURN NULL; END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(li) ORDER BY (li.sort_order, li.id)), '[]'::jsonb) INTO v_items
  FROM (
    SELECT id, sort_order, description, quantity, unit_price, subtotal,
           is_optional, client_accepted
    FROM public.proposal_line_items
    WHERE proposal_id = (v_proposal->>'id')::uuid
    ORDER BY sort_order, id
  ) li;

  SELECT to_jsonb(o) INTO v_org
  FROM (
    SELECT id, name, slug, logo_url, monogram_url, header_image_url,
           footer_image_url, brand_color, tagline, contact_email,
           contact_phone, social_website, mailing_address
    FROM public.organizations
    WHERE id = (v_proposal->>'org_id')::uuid
  ) o;

  RETURN jsonb_build_object(
    'proposal', v_proposal,
    'line_items', v_items,
    'org', v_org
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_proposal_by_token(text) TO anon, authenticated;