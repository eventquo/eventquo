
-- Drop and recreate foreign keys with CASCADE for all tables referencing organizations

ALTER TABLE public.clients DROP CONSTRAINT clients_org_id_fkey;
ALTER TABLE public.clients ADD CONSTRAINT clients_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.trips DROP CONSTRAINT trips_org_id_fkey;
ALTER TABLE public.trips ADD CONSTRAINT trips_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.vendors DROP CONSTRAINT vendors_org_id_fkey;
ALTER TABLE public.vendors ADD CONSTRAINT vendors_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.tags DROP CONSTRAINT tags_org_id_fkey;
ALTER TABLE public.tags ADD CONSTRAINT tags_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.user_roles DROP CONSTRAINT user_roles_org_id_fkey;
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.admin_invites DROP CONSTRAINT admin_invites_org_id_fkey;
ALTER TABLE public.admin_invites ADD CONSTRAINT admin_invites_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.agreement_templates DROP CONSTRAINT agreement_templates_org_id_fkey;
ALTER TABLE public.agreement_templates ADD CONSTRAINT agreement_templates_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.agreements DROP CONSTRAINT agreements_org_id_fkey;
ALTER TABLE public.agreements ADD CONSTRAINT agreements_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.blocked_dates DROP CONSTRAINT blocked_dates_org_id_fkey;
ALTER TABLE public.blocked_dates ADD CONSTRAINT blocked_dates_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.booking_links DROP CONSTRAINT IF EXISTS booking_links_org_id_fkey;
ALTER TABLE public.booking_links ADD CONSTRAINT booking_links_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.client_types DROP CONSTRAINT client_types_org_id_fkey;
ALTER TABLE public.client_types ADD CONSTRAINT client_types_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.custom_fields DROP CONSTRAINT custom_fields_org_id_fkey;
ALTER TABLE public.custom_fields ADD CONSTRAINT custom_fields_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.email_batches DROP CONSTRAINT email_batches_org_id_fkey;
ALTER TABLE public.email_batches ADD CONSTRAINT email_batches_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.event_todos DROP CONSTRAINT event_todos_org_id_fkey;
ALTER TABLE public.event_todos ADD CONSTRAINT event_todos_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.event_todo_notes DROP CONSTRAINT event_todo_notes_org_id_fkey;
ALTER TABLE public.event_todo_notes ADD CONSTRAINT event_todo_notes_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.event_types DROP CONSTRAINT event_types_org_id_fkey;
ALTER TABLE public.event_types ADD CONSTRAINT event_types_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.expense_categories DROP CONSTRAINT expense_categories_org_id_fkey;
ALTER TABLE public.expense_categories ADD CONSTRAINT expense_categories_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.expenses DROP CONSTRAINT expenses_org_id_fkey;
ALTER TABLE public.expenses ADD CONSTRAINT expenses_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.forms DROP CONSTRAINT forms_org_id_fkey;
ALTER TABLE public.forms ADD CONSTRAINT forms_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;

ALTER TABLE public.invoice_line_items DROP CONSTRAINT invoice_line_items_org_id_fkey;
ALTER TABLE public.invoice_line_items ADD CONSTRAINT invoice_line_items_org_id_fkey FOREIGN KEY (org_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
