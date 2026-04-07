
ALTER TABLE public.invoice_line_items
  ADD COLUMN IF NOT EXISTS description text DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_popular boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS teaser_text text DEFAULT '',
  ADD COLUMN IF NOT EXISTS suggested_slot text DEFAULT '',
  ADD COLUMN IF NOT EXISTS image_url text DEFAULT '',
  ADD COLUMN IF NOT EXISTS show_on_itinerary boolean DEFAULT false;
