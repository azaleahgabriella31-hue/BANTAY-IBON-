-- ============================================================================
-- BANTAY IBON — AUTHORITATIVE SUPABASE POSTGRESQL SCHEMA & SEED SCRIPT
-- ============================================================================
-- Complete, self-contained SQL schema ready to paste into the Supabase SQL Editor.
-- Provisions all tables, relationships, indexes, updated_at triggers, auth triggers,
-- Row Level Security (RLS) policies, server-side grading RPCs, storage buckets,
-- and rich seed data for Philippine bird species, quizzes, laws, and emergency contacts.
-- ============================================================================

-- 1. EXTENSIONS & HELPER FUNCTIONS
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Secure admin role checker for RLS policies
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT role = 'admin' FROM public.profiles WHERE id = auth.uid()),
    false
  );
$$;

-- ============================================================================
-- 2. CORE TABLES
-- ============================================================================

-- PROFILES (Linked directly to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  avatar_url text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatic profile provisioner on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    'user'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- SPECIES ARCHIVE
CREATE TABLE IF NOT EXISTS public.species (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  common_name text NOT NULL,
  scientific_name text NOT NULL,
  conservation_status text NOT NULL CHECK (
    conservation_status IN (
      'Critically Endangered',
      'Endangered',
      'Vulnerable',
      'Near Threatened',
      'Least Concern'
    )
  ),
  description text,
  appearance text,
  habitat text,
  distribution text,
  diet text,
  behavior text,
  threats text,
  image_path text,
  image_alt text,
  external_website_url text,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_species_published_name ON public.species(is_published, common_name);
CREATE INDEX IF NOT EXISTS idx_species_status ON public.species(conservation_status);

DROP TRIGGER IF EXISTS trg_species_updated_at ON public.species;
CREATE TRIGGER trg_species_updated_at
  BEFORE UPDATE ON public.species
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- FAVORITE SPECIES
CREATE TABLE IF NOT EXISTS public.favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  species_id uuid NOT NULL REFERENCES public.species(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_favorites_user_species UNIQUE (user_id, species_id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_user_created ON public.favorites(user_id, created_at DESC);

-- QUIZ QUESTIONS
CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_text text NOT NULL,
  question_type text NOT NULL DEFAULT 'multiple_choice' CHECK (question_type IN ('multiple_choice', 'true_false')),
  difficulty text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  species_id uuid REFERENCES public.species(id) ON DELETE SET NULL,
  explanation text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quiz_questions_diff_active ON public.quiz_questions(difficulty, is_active);

DROP TRIGGER IF EXISTS trg_quiz_questions_updated_at ON public.quiz_questions;
CREATE TRIGGER trg_quiz_questions_updated_at
  BEFORE UPDATE ON public.quiz_questions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- QUIZ OPTIONS
CREATE TABLE IF NOT EXISTS public.quiz_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
  option_text text NOT NULL,
  sort_order integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quiz_options_question_sort ON public.quiz_options(question_id, sort_order ASC);

-- QUIZ ANSWER KEYS (Protected: normal users cannot read directly)
CREATE TABLE IF NOT EXISTS public.quiz_answer_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL UNIQUE REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
  correct_option_id uuid NOT NULL REFERENCES public.quiz_options(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quiz_keys_question ON public.quiz_answer_keys(question_id);

-- QUIZ ATTEMPTS
CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  difficulty text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  total_questions integer NOT NULL DEFAULT 0,
  correct_answers integer NOT NULL DEFAULT 0,
  score integer NOT NULL DEFAULT 0,
  score_percentage numeric(5,2) NOT NULL DEFAULT 0,
  percentage numeric(5,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_date ON public.quiz_attempts(user_id, created_at DESC);

-- QUIZ ATTEMPT ANSWERS
CREATE TABLE IF NOT EXISTS public.quiz_attempt_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.quiz_attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
  selected_option_id uuid REFERENCES public.quiz_options(id) ON DELETE SET NULL,
  is_correct boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quiz_attempt_answers_attempt ON public.quiz_attempt_answers(attempt_id);

-- CONSERVATION RESOURCES
CREATE TABLE IF NOT EXISTS public.conservation_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  sort_order integer NOT NULL DEFAULT 1,
  summary text,
  content text NOT NULL,
  image_path text,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_conservation_pub_order ON public.conservation_resources(is_published, sort_order ASC);

DROP TRIGGER IF EXISTS trg_conservation_updated_at ON public.conservation_resources;
CREATE TRIGGER trg_conservation_updated_at
  BEFORE UPDATE ON public.conservation_resources
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- EMERGENCY CONTACTS
CREATE TABLE IF NOT EXISTS public.emergency_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization text NOT NULL,
  region text,
  phone text,
  email text,
  website text,
  social_media text,
  address text,
  description text,
  is_verified boolean NOT NULL DEFAULT true,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_emergency_contacts_region ON public.emergency_contacts(region, is_published);

DROP TRIGGER IF EXISTS trg_emergency_contacts_updated_at ON public.emergency_contacts;
CREATE TRIGGER trg_emergency_contacts_updated_at
  BEFORE UPDATE ON public.emergency_contacts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- WILDLIFE LAWS & REGULATIONS
CREATE TABLE IF NOT EXISTS public.wildlife_laws (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  republic_act_number text,
  effective_date date,
  source_url text,
  summary text,
  content text,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wildlife_laws_pub ON public.wildlife_laws(is_published, created_at ASC);

DROP TRIGGER IF EXISTS trg_wildlife_laws_updated_at ON public.wildlife_laws;
CREATE TRIGGER trg_wildlife_laws_updated_at
  BEFORE UPDATE ON public.wildlife_laws
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- HELP ARTICLES
CREATE TABLE IF NOT EXISTS public.help_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  article_type text NOT NULL DEFAULT 'faq' CHECK (article_type IN ('faq', 'guide', 'terms', 'privacy')),
  category text,
  sort_order integer NOT NULL DEFAULT 1,
  content text NOT NULL,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_help_articles_type_order ON public.help_articles(article_type, sort_order ASC);

DROP TRIGGER IF EXISTS trg_help_articles_updated_at ON public.help_articles;
CREATE TRIGGER trg_help_articles_updated_at
  BEFORE UPDATE ON public.help_articles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- BIRD JOURNAL ENTRIES
CREATE TABLE IF NOT EXISTS public.bird_journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  species_id uuid REFERENCES public.species(id) ON DELETE SET NULL,
  common_name text NOT NULL DEFAULT 'Unidentified Bird',
  scientific_name text,
  observation_date date NOT NULL DEFAULT CURRENT_DATE,
  location text,
  description text,
  physical_characteristics text,
  behavior text,
  notes text,
  image_path text,
  ai_identification_result text,
  identification_status text NOT NULL DEFAULT 'unidentified'
    CHECK (identification_status IN ('unidentified', 'ai_suggested', 'user_confirmed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bird_journal_user_date ON public.bird_journal_entries(user_id, observation_date DESC);

DROP TRIGGER IF EXISTS trg_bird_journal_updated_at ON public.bird_journal_entries;
CREATE TRIGGER trg_bird_journal_updated_at
  BEFORE UPDATE ON public.bird_journal_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- AI CONVERSATIONS
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New Bird Conversation',
  context_type text NOT NULL DEFAULT 'general'
    CHECK (context_type IN ('general', 'bird_identification', 'species', 'journal')),
  species_id uuid REFERENCES public.species(id) ON DELETE SET NULL,
  journal_entry_id uuid REFERENCES public.bird_journal_entries(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_updated ON public.ai_conversations(user_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_ai_conversations_updated_at ON public.ai_conversations;
CREATE TRIGGER trg_ai_conversations_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- AI MESSAGES
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  attachment_path text,
  attachment_type text,
  attachment_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_messages_conv_created ON public.ai_messages(conversation_id, created_at ASC);

-- ============================================================================
-- 3. SERVER-SIDE SECURE QUIZ GRADING RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.submit_quiz_attempt(
  p_difficulty text,
  p_answers jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_attempt_id uuid;
  v_total integer := 0;
  v_correct integer := 0;
  v_pct numeric(5,2) := 0;
  v_answer jsonb;
  v_qid uuid;
  v_optid uuid;
  v_is_correct boolean;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit quiz attempts.';
  END IF;

  v_total := COALESCE(jsonb_array_length(p_answers), 0);
  IF v_total = 0 THEN
    RAISE EXCEPTION 'No answers provided for evaluation.';
  END IF;

  INSERT INTO public.quiz_attempts (
    user_id,
    difficulty,
    total_questions,
    correct_answers,
    score,
    score_percentage,
    percentage
  )
  VALUES (
    v_user_id,
    LOWER(p_difficulty),
    v_total,
    0,
    0,
    0,
    0
  )
  RETURNING id INTO v_attempt_id;

  FOR v_answer IN SELECT * FROM jsonb_array_elements(p_answers)
  LOOP
    v_qid := (v_answer->>'question_id')::uuid;
    v_optid := (v_answer->>'selected_option_id')::uuid;

    SELECT EXISTS (
      SELECT 1 FROM public.quiz_answer_keys
      WHERE question_id = v_qid AND correct_option_id = v_optid
    ) INTO v_is_correct;

    IF v_is_correct THEN
      v_correct := v_correct + 1;
    END IF;

    INSERT INTO public.quiz_attempt_answers (
      attempt_id,
      question_id,
      selected_option_id,
      is_correct
    )
    VALUES (
      v_attempt_id,
      v_qid,
      v_optid,
      v_is_correct
    );
  END LOOP;

  IF v_total > 0 THEN
    v_pct := ROUND((v_correct::numeric / v_total::numeric) * 100, 2);
  END IF;

  UPDATE public.quiz_attempts
  SET
    correct_answers = v_correct,
    score = v_correct,
    score_percentage = v_pct,
    percentage = v_pct
  WHERE id = v_attempt_id;

  RETURN jsonb_build_object(
    'id', v_attempt_id,
    'attempt_id', v_attempt_id,
    'total_questions', v_total,
    'correct_answers', v_correct,
    'score', v_correct,
    'score_percentage', v_pct,
    'percentage', v_pct
  );
END;
$$;

-- Create grade_quiz alias
CREATE OR REPLACE FUNCTION public.grade_quiz(
  p_difficulty text,
  p_answers jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN public.submit_quiz_attempt(p_difficulty, p_answers);
END;
$$;

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.species ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_answer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conservation_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wildlife_laws ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bird_journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;

-- Profiles Policies
DROP POLICY IF EXISTS "Authenticated read profiles" ON public.profiles;
CREATE POLICY "Authenticated read profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND (
      role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
      OR (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()) = 'admin'
    )
  );

-- Species Policies
DROP POLICY IF EXISTS "Public read published species" ON public.species;
CREATE POLICY "Public read published species"
  ON public.species FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage species" ON public.species;
CREATE POLICY "Admins manage species"
  ON public.species FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Favorites Policies
DROP POLICY IF EXISTS "Users manage own favorites" ON public.favorites;
CREATE POLICY "Users manage own favorites"
  ON public.favorites FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Quiz Questions Policies
DROP POLICY IF EXISTS "Public read active questions" ON public.quiz_questions;
CREATE POLICY "Public read active questions"
  ON public.quiz_questions FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage questions" ON public.quiz_questions;
CREATE POLICY "Admins manage questions"
  ON public.quiz_questions FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Quiz Options Policies
DROP POLICY IF EXISTS "Public read quiz options" ON public.quiz_options;
CREATE POLICY "Public read quiz options"
  ON public.quiz_options FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.quiz_questions q
      WHERE q.id = question_id AND (q.is_active = true OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "Admins manage quiz options" ON public.quiz_options;
CREATE POLICY "Admins manage quiz options"
  ON public.quiz_options FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Quiz Answer Keys Policies (Strict Admin Only)
DROP POLICY IF EXISTS "Admins manage quiz answer keys" ON public.quiz_answer_keys;
CREATE POLICY "Admins manage quiz answer keys"
  ON public.quiz_answer_keys FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Quiz Attempts Policies
DROP POLICY IF EXISTS "Users read own attempts" ON public.quiz_attempts;
CREATE POLICY "Users read own attempts"
  ON public.quiz_attempts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users insert own attempts" ON public.quiz_attempts;
CREATE POLICY "Users insert own attempts"
  ON public.quiz_attempts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Quiz Attempt Answers Policies
DROP POLICY IF EXISTS "Users read own attempt answers" ON public.quiz_attempt_answers;
CREATE POLICY "Users read own attempt answers"
  ON public.quiz_attempt_answers FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.quiz_attempts a
      WHERE a.id = attempt_id AND (a.user_id = auth.uid() OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "Users insert own attempt answers" ON public.quiz_attempt_answers;
CREATE POLICY "Users insert own attempt answers"
  ON public.quiz_attempt_answers FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.quiz_attempts a
      WHERE a.id = attempt_id AND a.user_id = auth.uid()
    )
  );

-- Conservation Resources Policies
DROP POLICY IF EXISTS "Public read conservation" ON public.conservation_resources;
CREATE POLICY "Public read conservation"
  ON public.conservation_resources FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage conservation" ON public.conservation_resources;
CREATE POLICY "Admins manage conservation"
  ON public.conservation_resources FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Emergency Contacts Policies
DROP POLICY IF EXISTS "Public read contacts" ON public.emergency_contacts;
CREATE POLICY "Public read contacts"
  ON public.emergency_contacts FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage contacts" ON public.emergency_contacts;
CREATE POLICY "Admins manage contacts"
  ON public.emergency_contacts FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Wildlife Laws Policies
DROP POLICY IF EXISTS "Public read laws" ON public.wildlife_laws;
CREATE POLICY "Public read laws"
  ON public.wildlife_laws FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage laws" ON public.wildlife_laws;
CREATE POLICY "Admins manage laws"
  ON public.wildlife_laws FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Help Articles Policies
DROP POLICY IF EXISTS "Public read help articles" ON public.help_articles;
CREATE POLICY "Public read help articles"
  ON public.help_articles FOR SELECT
  TO anon, authenticated
  USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage help articles" ON public.help_articles;
CREATE POLICY "Admins manage help articles"
  ON public.help_articles FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Bird Journal Policies
DROP POLICY IF EXISTS "Users read own journal entries" ON public.bird_journal_entries;
CREATE POLICY "Users read own journal entries"
  ON public.bird_journal_entries FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own journal entries" ON public.bird_journal_entries;
CREATE POLICY "Users insert own journal entries"
  ON public.bird_journal_entries FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own journal entries" ON public.bird_journal_entries;
CREATE POLICY "Users update own journal entries"
  ON public.bird_journal_entries FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own journal entries" ON public.bird_journal_entries;
CREATE POLICY "Users delete own journal entries"
  ON public.bird_journal_entries FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- AI Conversations Policies
DROP POLICY IF EXISTS "Users manage own conversations" ON public.ai_conversations;
CREATE POLICY "Users manage own conversations"
  ON public.ai_conversations FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- AI Messages Policies
DROP POLICY IF EXISTS "Users read own conversation messages" ON public.ai_messages;
CREATE POLICY "Users read own conversation messages"
  ON public.ai_messages FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users insert own conversation messages" ON public.ai_messages;
CREATE POLICY "Users insert own conversation messages"
  ON public.ai_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users delete own conversation messages" ON public.ai_messages;
CREATE POLICY "Users delete own conversation messages"
  ON public.ai_messages FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );

-- ============================================================================
-- 5. GRANTS
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_quiz_attempt(text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.grade_quiz(text, jsonb) TO authenticated, service_role;

-- ============================================================================
-- 6. STORAGE BUCKETS & STORAGE POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'bird-images',
    'bird-images',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'bird-journal-uploads',
    'bird-journal-uploads',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain']
  )
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read bird-images" ON storage.objects;
CREATE POLICY "Public read bird-images"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'bird-images');

DROP POLICY IF EXISTS "Admin write bird-images" ON storage.objects;
CREATE POLICY "Admin write bird-images"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'bird-images'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  )
  WITH CHECK (
    bucket_id = 'bird-images'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "Owner read bird-journal-uploads" ON storage.objects;
CREATE POLICY "Owner read bird-journal-uploads"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'bird-journal-uploads'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owner insert bird-journal-uploads" ON storage.objects;
CREATE POLICY "Owner insert bird-journal-uploads"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'bird-journal-uploads'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owner delete bird-journal-uploads" ON storage.objects;
CREATE POLICY "Owner delete bird-journal-uploads"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'bird-journal-uploads'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 7. RICH SEED DATA (PHILIPPINE AVIAN BIODIVERSITY)
-- ============================================================================

-- 7.1 SPECIES
INSERT INTO public.species (
  id, common_name, scientific_name, conservation_status,
  description, appearance, habitat, distribution, diet, behavior, threats,
  image_path, image_alt, is_published
)
VALUES
  (
    'a0000000-0000-0000-0000-000000000001',
    'Philippine Eagle',
    'Pithecophaga jefferyi',
    'Critically Endangered',
    'The national bird of the Philippines and one of the largest, most powerful eagles on Earth. It inhabits virgin primary rainforests and plays a critical apex role in island ecology.',
    'Massive crest of shaggy golden-brown feathers, blue-grey eyes, dark hooked bill, rich brown plumage on back and wings, pure white underparts, and powerful yellow talons.',
    'Primary lowland and montane dipterocarp rainforests from 100 to 1,800 meters elevation.',
    'Endemic to the Philippines; found across Luzon, Samar, Leyte, and Mindanao.',
    'Carnivorous apex predator; hunts flying lemurs (colugos), palm civets, monkeys, snakes, and large monitor lizards.',
    'Monogamous pair bond for life; nests in the crowns of giant emergent dipterocarp trees, raising one chick every two years.',
    'Deforestation, illegal logging, mining concessions, hunting, shooting, and accidental trapping in nylon snares.',
    'hero_eagle_settled_1795879701632.jpg',
    'Philippine Eagle perched proudly in the rainforest canopy with majestic crest',
    true
  ),
  (
    'a0000000-0000-0000-0000-000000000002',
    'Philippine Cockatoo',
    'Cacatua haematuropygia',
    'Critically Endangered',
    'Locally known as the Katala, this striking white cockatoo is renowned for its raucous calls and social foraging flocks.',
    'Pure white plumage with distinct reddish-orange undertail coverts, yellowish underwing wash, pale horn-colored bill, and small erect white crest.',
    'Lowland coastal forests, mangrove belts, and agricultural fringes adjacent to primary forest.',
    'Palawan faunal region, with small isolated relict populations in Sulu and Polillo.',
    'Herbivorous; feeds on native tree seeds, wild figs, palm fruits, and occasional agricultural grain.',
    'Gregarious roosting in traditional trees; highly vocal during morning and late afternoon canopy departures.',
    'Intense illegal wildlife pet trade, poaching of chicks from tree hollows, and coastal forest conversion.',
    NULL,
    'Philippine Cockatoo perched on a mangrove branch',
    true
  ),
  (
    'a0000000-0000-0000-0000-000000000003',
    'Palawan Peacock-Pheasant',
    'Polyplectron napoleonis',
    'Vulnerable',
    'Known locally as Tandikan, this extraordinarily ornate ground bird is emblematic of Palawan forest biodiversity.',
    'Male features an iridescent electric blue and green crest, iridescent eye-spots (ocelli) across deep blue-black wings, and black body. Females are warm mottled brown.',
    'Primary and mature secondary lowland rainforest from sea level up to 800 meters.',
    'Endemic strictly to Palawan island.',
    'Omnivorous ground forager; consumes fallen fruits, seeds, insects, earthworms, and forest floor invertebrates.',
    'Shy, terrestrial, and highly territorial; males clear display courts on the forest floor for courtship dances.',
    'Habitat fragmentation from logging and road building, illegal trapping for aviaries, and human encroachment.',
    NULL,
    'Male Palawan Peacock-Pheasant displaying iridescent blue-green plumage',
    true
  ),
  (
    'a0000000-0000-0000-0000-000000000004',
    'Sulu Hornbill',
    'Anthracoceros montani',
    'Critically Endangered',
    'Among the rarest birds on Earth, with fewer than 40 wild individuals estimated remaining in the Sulu Archipelago.',
    'Medium-sized black hornbill with a prominent ivory-white tail, large jet-black bill, and high rounded casque. Eyes are stark white in males and dark brown in females.',
    'Primary montane and hill dipterocarp forests on volcanic slopes.',
    'Endemic strictly to the Sulu Archipelago (presently restricted to Tawi-Tawi).',
    'Frugivorous; specialized feeder on canopy fruits, particularly strangler figs (Ficus species).',
    'Arboreal; pairs travel through high canopy calling with deep resonant notes.',
    'Extreme forest clearing for agriculture, armed conflict hindering field conservation, and shooting.',
    NULL,
    'Sulu Hornbill perched high on a canopy branch in Tawi-Tawi',
    true
  ),
  (
    'a0000000-0000-0000-0000-000000000005',
    'Luzon Bleeding-heart',
    'Gallicolumba luzonica',
    'Near Threatened',
    'A secretive ground dove characterized by an astonishing vivid crimson splash on its snow-white breast that mimics a bleeding wound.',
    'Slate-grey upperparts with iridescent bronze-purple sheen, clean white breast with vivid blood-red central patch, and coral-red legs.',
    'Dense lowland primary forest floor and moist secondary rainforest leaf litter.',
    'Endemic to central and southern Luzon and Polillo islands.',
    'Terrestrial seed eater; collects fallen forest seeds, berries, and small soil insects.',
    'Fast terrestrial runner; prefers to run through understory rather than take flight when approached.',
    'Snare trapping intended for game birds, pet trade capture, and lowland dipterocarp forest clearance.',
    NULL,
    'Luzon Bleeding-heart ground dove foraging on leaf litter',
    true
  ),
  (
    'a0000000-0000-0000-0000-000000000006',
    'Rufous Hornbill',
    'Buceros hydrocorax',
    'Vulnerable',
    'Known as the Kalaw or Clock of the Mountains, its deep resonant honking calls ring through Philippine rainforests at regular intervals.',
    'Very large hornbill with dark rufous body plumage, enormous crimson-red bill topped by a flat-topped casque, and pure white tail.',
    'Canopy of undisturbed primary evergreen and dipterocarp rainforest up to 2,100 meters.',
    'Endemic across Luzon, Marinduque, Samar, Leyte, Bohol, and Mindanao.',
    'Consumes large canopy fruits, figs, small reptiles, nestling birds, and large insects.',
    'Flies with heavy, audible wingbeats; plays essential ecological role as prime forest seed disperser.',
    'Targeted hunting for food and casque trophies, combined with felling of large cavity nesting trees.',
    NULL,
    'Rufous Hornbill Kalaw perched with prominent red casque',
    true
  ),
  (
    'a0000000-0000-0000-0000-000000000007',
    'Cebu Flowerpecker',
    'Dicaeum quadricolor',
    'Critically Endangered',
    'Feared extinct for decades following nearly complete forest clearance on Cebu, this tiny bird was miraculously rediscovered in 1992.',
    'Tiny, compact bird; males possess scarlet upper back, iridescent blue-black wings, yellow lower back, and white underparts.',
    'Remaining fragments of limestone forest and moist scrub on steep limestone karst.',
    'Endemic strictly to Cebu island (principally Tabunan and Alcoy forest reserves).',
    'Frugivorous; feeds extensively on parasitic mistletoe berries (Loranthaceae) and flowering nectar.',
    'Restless and active canopy feeder; darts rapidly between mistletoe clusters while uttering high ticking calls.',
    'Cebu has less than 0.03% original forest cover remaining; extreme habitat loss and competition with red-keeled flowerpecker.',
    NULL,
    'Cebu Flowerpecker perched on a mistletoe twig',
    true
  ),
  (
    'a0000000-0000-0000-0000-000000000008',
    'Philippine Trogon',
    'Harpactes ardens',
    'Least Concern',
    'Locally known as Ibong Adarna after the mythical healing bird of Philippine folklore, renowned for its brilliant iridescent coloration.',
    'Male has jet-black head, deep rose-red belly and underparts, yellow-olive mantle, cobalt blue facial skin, and yellow bill.',
    'Understory and middle story of primary and mature secondary lowland rainforest.',
    'Endemic across Luzon, Marinduque, Samar, Leyte, Bohol, and Mindanao.',
    'Insectivorous; sally-gleans large caterpillars, stick insects, beetles, and small tree cicadas.',
    'Sluggish perch hunter; sits motionless on shaded vines scanning foliage before making quick acrobatic sorties.',
    'Forest degradation and localized loss of shaded understory vegetation.',
    NULL,
    'Philippine Trogon Ibong Adarna perched on rainforest vine',
    true
  )
ON CONFLICT (id) DO UPDATE
SET
  common_name = EXCLUDED.common_name,
  scientific_name = EXCLUDED.scientific_name,
  conservation_status = EXCLUDED.conservation_status,
  description = EXCLUDED.description,
  appearance = EXCLUDED.appearance,
  habitat = EXCLUDED.habitat,
  distribution = EXCLUDED.distribution,
  diet = EXCLUDED.diet,
  behavior = EXCLUDED.behavior,
  threats = EXCLUDED.threats,
  image_path = COALESCE(EXCLUDED.image_path, public.species.image_path),
  image_alt = EXCLUDED.image_alt,
  is_published = EXCLUDED.is_published;

-- 7.2 QUIZ QUESTIONS & OPTIONS & KEYS
-- Question 1 (Easy)
INSERT INTO public.quiz_questions (id, question_text, question_type, difficulty, explanation, is_active)
VALUES (
  'b0000000-0000-0000-0000-000000000001',
  'What is the official National Bird of the Philippines?',
  'multiple_choice',
  'easy',
  'Proclamation No. 615 signed in 1995 officially declared the Philippine Eagle (Pithecophaga jefferyi) as the National Bird of the Philippines.',
  true
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.quiz_options (id, question_id, option_text, sort_order)
VALUES
  ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'Philippine Eagle (Pithecophaga jefferyi)', 1),
  ('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 'Maya Bird (Eurasian Tree Sparrow)', 2),
  ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001', 'Rufous Hornbill (Kalaw)', 3),
  ('c0000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000001', 'Palawan Peacock-Pheasant (Tandikan)', 4)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.quiz_answer_keys (question_id, correct_option_id)
VALUES ('b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001')
ON CONFLICT (question_id) DO UPDATE SET correct_option_id = EXCLUDED.correct_option_id;

-- Question 2 (Easy)
INSERT INTO public.quiz_questions (id, question_text, question_type, difficulty, explanation, is_active)
VALUES (
  'b0000000-0000-0000-0000-000000000002',
  'Which Philippine bird is known for a distinctive crimson red patch on its white breast that resembles a wound?',
  'multiple_choice',
  'easy',
  'The Luzon Bleeding-heart (Gallicolumba luzonica) has an unmistakable bright red patch in the center of its pure white breast.',
  true
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.quiz_options (id, question_id, option_text, sort_order)
VALUES
  ('c0000000-0000-0000-0000-000000000005', 'b0000000-0000-0000-0000-000000000002', 'Luzon Bleeding-heart (Gallicolumba luzonica)', 1),
  ('c0000000-0000-0000-0000-000000000006', 'b0000000-0000-0000-0000-000000000002', 'Philippine Trogon (Harpactes ardens)', 2),
  ('c0000000-0000-0000-0000-000000000007', 'b0000000-0000-0000-0000-000000000002', 'Red-vented Cockatoo (Katala)', 3),
  ('c0000000-0000-0000-0000-000000000008', 'b0000000-0000-0000-0000-000000000002', 'Cebu Flowerpecker', 4)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.quiz_answer_keys (question_id, correct_option_id)
VALUES ('b0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000005')
ON CONFLICT (question_id) DO UPDATE SET correct_option_id = EXCLUDED.correct_option_id;

-- Question 3 (Medium)
INSERT INTO public.quiz_questions (id, question_text, question_type, difficulty, explanation, is_active)
VALUES (
  'b0000000-0000-0000-0000-000000000003',
  'On which Philippine island is the critically endangered Katala (Philippine Cockatoo) primarily safeguarded today?',
  'multiple_choice',
  'medium',
  'Palawan hosts the most critical remaining sanctuaries for the Philippine Cockatoo, especially protected islands like Rasa Island Wildlife Sanctuary.',
  true
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.quiz_options (id, question_id, option_text, sort_order)
VALUES
  ('c0000000-0000-0000-0000-000000000009', 'b0000000-0000-0000-0000-000000000003', 'Palawan', 1),
  ('c0000000-0000-0000-0000-000000000010', 'b0000000-0000-0000-0000-000000000003', 'Batanes', 2),
  ('c0000000-0000-0000-0000-000000000011', 'b0000000-0000-0000-0000-000000000003', 'Bohol', 3),
  ('c0000000-0000-0000-0000-000000000012', 'b0000000-0000-0000-0000-000000000003', 'Catanduanes', 4)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.quiz_answer_keys (question_id, correct_option_id)
VALUES ('b0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000009')
ON CONFLICT (question_id) DO UPDATE SET correct_option_id = EXCLUDED.correct_option_id;

-- Question 4 (Hard)
INSERT INTO public.quiz_questions (id, question_text, question_type, difficulty, explanation, is_active)
VALUES (
  'b0000000-0000-0000-0000-000000000004',
  'Under Philippine Republic Act No. 9147, what is the maximum penalty for killing or destroying critically endangered wildlife species?',
  'multiple_choice',
  'hard',
  'Section 28 of RA 9147 prescribes imprisonment of six years and one day to twelve years and/or a fine of up to 1,000,000 pesos for killing critically endangered species.',
  true
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.quiz_options (id, question_id, option_text, sort_order)
VALUES
  ('c0000000-0000-0000-0000-000000000013', 'b0000000-0000-0000-0000-000000000004', 'Up to 12 years imprisonment and/or 1,000,000 PHP fine', 1),
  ('c0000000-0000-0000-0000-000000000014', 'b0000000-0000-0000-0000-000000000004', '6 months imprisonment and 10,000 PHP fine', 2),
  ('c0000000-0000-0000-0000-000000000015', 'b0000000-0000-0000-0000-000000000004', 'Community service and oral warning', 3),
  ('c0000000-0000-0000-0000-000000000016', 'b0000000-0000-0000-0000-000000000004', 'Confiscation of equipment only with no jail time', 4)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.quiz_answer_keys (question_id, correct_option_id)
VALUES ('b0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000013')
ON CONFLICT (question_id) DO UPDATE SET correct_option_id = EXCLUDED.correct_option_id;

-- 7.3 CONSERVATION RESOURCES
INSERT INTO public.conservation_resources (title, category, sort_order, summary, content, is_published)
VALUES
  (
    'Protecting Lowland Dipterocarp Canopies',
    'Habitat Restoration',
    1,
    'Why primary dipterocarp rainforests are vital nesting sanctuaries for large raptors and hornbills.',
    'The Philippine dipterocarp forest constitutes the architectural backbone of Philippine terrestrial biodiversity. Emergent trees reaching over 50 meters in height, such as Shorea and Parashorea species, provide the only viable nesting sites for massive birds like the Philippine Eagle and Rufous Hornbill. Sustaining contiguous corridors between forest patches prevents genetic isolation and localized extinction.',
    true
  ),
  (
    'Mangrove Belts and Coastal Wetland Flyways',
    'Wetland Conservation',
    2,
    'Critical staging grounds for resident and East Asian-Australasian Flyway migratory waterbirds.',
    'Philippine coastal wetlands, tidal mudflats, and mangrove ecosystems serve as indispensable stopover points for thousands of migratory shorebirds traveling along the East Asian-Australasian Flyway. Protecting Olango Island Wildlife Sanctuary, Candaba Swamps, and Naujan Lake from urban reclamation ensures migratory survival and supports local fisheries.',
    true
  ),
  (
    'Community Forest Patrols and Bantay Gubat Networks',
    'Community Stewardship',
    3,
    'Empowering indigenous communities and local forest guards as front-line biodiversity defenders.',
    'Effective conservation relies on indigenous peoples and community wildlife enforcement officers (Bantay Gubat). Providing legal protection, field equipment, living honoraria, and biological monitoring training empowers local stewards to intercept illegal poaching, dismantle bird snares, and report unauthorized timber poaching to authorities.',
    true
  )
ON CONFLICT DO NOTHING;

-- 7.4 WILDLIFE EMERGENCY CONTACTS
INSERT INTO public.emergency_contacts (organization, region, phone, email, website, address, description, is_verified, is_published)
VALUES
  (
    'DENR Biodiversity Management Bureau (BMB)',
    'National Capital Region',
    '(02) 8924-6031 to 35',
    'bmb@bmb.gov.ph',
    'https://bmb.gov.ph',
    'Ninoy Aquino Parks and Wildlife Center, North Avenue, Diliman, Quezon City',
    'The national government bureau responsible for wildlife protection policies, CITES enforcement, and the national Wildlife Rescue Center.',
    true,
    true
  ),
  (
    'Philippine Eagle Foundation (PEF)',
    'Mindanao / Davao Region',
    '+63 82 271-8041',
    'info@philippineeaglefoundation.org',
    'https://www.philippineeaglefoundation.org',
    'Philippine Eagle Center, Malagos, Baguio District, Davao City',
    'Leading non-profit dedicated to rescuing injured eagles, captive breeding, community conservation partnerships, and forest research.',
    true,
    true
  ),
  (
    'Katala Foundation, Inc. (KFI)',
    'MIMAROPA / Palawan',
    '+63 48 434-7693',
    'katala@katala.org',
    'https://www.philippinecockatoo.org',
    'P.O. Box 390, Puerto Princesa City, Palawan',
    'Pioneering Philippine Cockatoo conservation, nest-warden programs, and Palawan threatened wildlife rescue.',
    true,
    true
  ),
  (
    'DENR NCR Regional Wildlife Rescue Center',
    'National Capital Region',
    '(02) 8920-5621',
    'ncr@denr.gov.ph',
    'https://ncr.denr.gov.ph',
    'North Avenue, Diliman, Quezon City',
    'Regional intake and rehabilitation facility for surrendered, confiscated, or injured native wildlife in Metro Manila.',
    true,
    true
  )
ON CONFLICT DO NOTHING;

-- 7.5 PHILIPPINE WILDLIFE LAWS
INSERT INTO public.wildlife_laws (title, republic_act_number, effective_date, source_url, summary, content, is_published)
VALUES
  (
    'Wildlife Resources Conservation and Protection Act',
    'Republic Act No. 9147',
    '2001-07-30',
    'https://www.officialgazette.gov.ph/2001/07/30/republic-act-no-9147/',
    'The landmark national environmental statute conserving and protecting wildlife species and their habitats across the Philippine archipelago.',
    'Republic Act No. 9147 mandates strict penalties for illegal wildlife trade, poaching, bioprospecting without prior informed consent, and transport of native fauna. It prohibits the possession, sale, transport, and killing of threatened Philippine wildlife and establishes critical habitats.',
    true
  ),
  (
    'Expanded National Integrated Protected Areas System (ENIPAS) Act',
    'Republic Act No. 11038',
    '2018-06-22',
    'https://www.officialgazette.gov.ph/2018/06/22/republic-act-no-11038/',
    'Strengthens the governance, financing, and legal sanctions of protected landscapes, natural parks, and wildlife sanctuaries across the Philippines.',
    'Amending RA 7586, the ENIPAS Act of 2018 placed more than 90 ecologically significant areas under direct congressional protection, securing key biodiversity areas for endemic forest birds and migratory wetlands against commercial exploitation and conversion.',
    true
  ),
  (
    'Updated National List of Threatened Philippine Fauna',
    'DENR Administrative Order No. 2019-09',
    '2019-07-12',
    'https://bmb.gov.ph',
    'Official administrative categorization of Philippine bird species under Critically Endangered, Endangered, Vulnerable, and Other Threatened Species.',
    'DAO 2019-09 provides the legal taxonomy and classification of Philippine wildlife, guiding statutory penalties under RA 9147. All species profiles in Bantay Ibon align with this official classification.',
    true
  )
ON CONFLICT DO NOTHING;

-- 7.6 HELP ARTICLES
INSERT INTO public.help_articles (title, article_type, category, sort_order, content, is_published)
VALUES
  (
    'How do I save bird species to my favorites watchlist?',
    'faq',
    'Species & Directory',
    1,
    'When signed into your Bantay Ibon account, click the "Save" button on any species card in the Explore page or click the bookmark button on a detailed profile page. Your saved species are accessible at any time under "My Favorites".',
    true
  ),
  (
    'How does Bantay Ibon evaluate and grade quiz submissions?',
    'faq',
    'Quizzes',
    2,
    'All quiz submissions are evaluated directly on the secure Supabase database using PostgreSQL server functions. Correct answer keys are never transmitted to the browser, ensuring authentic learning assessments and tamper-proof scoring.',
    true
  ),
  (
    'How do I maintain my private Bird Journal?',
    'faq',
    'Bird Journal',
    3,
    'Your Bird Journal is accessible from the navigation menu under "Bird Journal". You can record field sightings with observation dates, habitat locations, field traits, and optional photograph uploads. You can also consult Birdie to analyze traits and suggest identifications.',
    true
  ),
  (
    'Terms and Conditions',
    'terms',
    'Legal',
    4,
    'Bantay Ibon is an educational wildlife intelligence and biodiversity platform. Content, species records, and wildlife law references are provided for public educational and conservation awareness. AI assistant determinations are guidance tools and do not substitute for formal scientific verification.',
    true
  ),
  (
    'Privacy Policy',
    'privacy',
    'Legal',
    5,
    'Bantay Ibon respects user privacy. Personal account details, private bird journal notes, field observation photographs, and AI conversation histories are stored securely with database Row Level Security and are never shared or made publicly readable without explicit user authorization.',
    true
  )
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 8. VERIFICATION QUERY (Run this to confirm installation)
-- ============================================================================
-- SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;
