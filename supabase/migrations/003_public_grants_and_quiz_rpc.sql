-- Migration 003: Verify Public Grants and RLS Read Access for Published Educational Tables
-- Run this if anonymous visitors receive 42501 permission denied errors on public content.

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.species TO anon, authenticated;
GRANT SELECT ON public.conservation_resources TO anon, authenticated;
GRANT SELECT ON public.emergency_contacts TO anon, authenticated;
GRANT SELECT ON public.wildlife_laws TO anon, authenticated;
GRANT SELECT ON public.help_articles TO anon, authenticated;
GRANT SELECT ON public.quiz_questions TO anon, authenticated;
GRANT SELECT ON public.quiz_options TO anon, authenticated;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.favorites TO authenticated;
GRANT SELECT ON public.quiz_attempts TO authenticated;
GRANT SELECT ON public.quiz_attempt_answers TO authenticated;

-- Admin privileges (enforced via RLS checking profiles.role = 'admin')
GRANT INSERT, UPDATE, DELETE ON public.species TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.conservation_resources TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.emergency_contacts TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.wildlife_laws TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.help_articles TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.quiz_questions TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.quiz_options TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_answer_keys TO authenticated;
