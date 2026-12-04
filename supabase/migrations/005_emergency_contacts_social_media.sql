-- Migration 005: Add social_media column to emergency_contacts table
-- Preserves all existing emergency contact records, relationships, and RLS policies.

ALTER TABLE public.emergency_contacts
  ADD COLUMN IF NOT EXISTS social_media text;
