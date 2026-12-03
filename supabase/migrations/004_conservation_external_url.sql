-- Migration 004: Add external reference URL field to conservation_resources
-- Preserves all existing conservation records, grants, and RLS policies.

ALTER TABLE public.conservation_resources
  ADD COLUMN IF NOT EXISTS external_website_url text;
