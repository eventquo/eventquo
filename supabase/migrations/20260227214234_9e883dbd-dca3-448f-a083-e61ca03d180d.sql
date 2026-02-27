
-- Add vendor to app_role enum (must be its own migration)
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'vendor';
