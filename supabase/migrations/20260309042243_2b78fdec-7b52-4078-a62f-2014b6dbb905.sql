
ALTER TABLE public.todos
ADD COLUMN parent_todo_id uuid REFERENCES public.todos(id) ON DELETE SET NULL,
ADD COLUMN batch_count integer NOT NULL DEFAULT 1;
