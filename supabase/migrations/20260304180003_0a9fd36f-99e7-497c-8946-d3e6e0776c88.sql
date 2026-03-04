INSERT INTO public.user_roles (user_id, role, org_id)
VALUES ('1d6535bd-c791-42db-b884-c8d7ad7899f3', 'staff', '59a972be-c98e-43c2-bcb7-9f18d10e6bcc')
ON CONFLICT DO NOTHING;