
ALTER TABLE public.client_comments
ADD COLUMN comm_type public.comm_type NOT NULL DEFAULT 'other',
ADD COLUMN subject text;
