
ALTER TABLE public.booking_links DROP CONSTRAINT booking_links_agreement_template_id_fkey;
ALTER TABLE public.booking_links ADD CONSTRAINT booking_links_agreement_template_id_fkey FOREIGN KEY (agreement_template_id) REFERENCES public.agreement_templates(id) ON DELETE SET NULL;

ALTER TABLE public.booking_links DROP CONSTRAINT booking_links_form_id_fkey;
ALTER TABLE public.booking_links ADD CONSTRAINT booking_links_form_id_fkey FOREIGN KEY (form_id) REFERENCES public.forms(id) ON DELETE SET NULL;

ALTER TABLE public.booking_links DROP CONSTRAINT booking_links_payment_term_id_fkey;
ALTER TABLE public.booking_links ADD CONSTRAINT booking_links_payment_term_id_fkey FOREIGN KEY (payment_term_id) REFERENCES public.payment_terms(id) ON DELETE SET NULL;

ALTER TABLE public.booking_links DROP CONSTRAINT booking_links_trip_id_fkey;
ALTER TABLE public.booking_links ADD CONSTRAINT booking_links_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES public.trips(id) ON DELETE CASCADE;
