
ALTER TABLE public.event_todos
  ADD COLUMN IF NOT EXISTS assigned_type text NOT NULL DEFAULT 'contact',
  ADD COLUMN IF NOT EXISTS assigned_vendor_id uuid REFERENCES public.vendors(id) ON DELETE SET NULL;
