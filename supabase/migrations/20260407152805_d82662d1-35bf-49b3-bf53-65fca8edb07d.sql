ALTER TABLE public.gallery_folders DROP CONSTRAINT gallery_folders_trip_org_unique;
ALTER TABLE public.gallery_folders ADD CONSTRAINT gallery_folders_trip_folder_unique UNIQUE (trip_id, folder_id);