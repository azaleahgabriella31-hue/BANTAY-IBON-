-- Migration 001: AI Conversations, AI Messages, and Bird Journal Entries
-- Preserves all original Bantay Ibon tables and enforces strict user ownership RLS.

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

CREATE INDEX IF NOT EXISTS idx_bird_journal_user_date
  ON public.bird_journal_entries(user_id, observation_date DESC);

DROP TRIGGER IF EXISTS trg_bird_journal_updated_at ON public.bird_journal_entries;
CREATE TRIGGER trg_bird_journal_updated_at
  BEFORE UPDATE ON public.bird_journal_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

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

CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_updated
  ON public.ai_conversations(user_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_ai_conversations_updated_at ON public.ai_conversations;
CREATE TRIGGER trg_ai_conversations_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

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

CREATE INDEX IF NOT EXISTS idx_ai_messages_conv_created
  ON public.ai_messages(conversation_id, created_at ASC);

ALTER TABLE public.bird_journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;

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

DROP POLICY IF EXISTS "Users manage own conversations" ON public.ai_conversations;
CREATE POLICY "Users manage own conversations"
  ON public.ai_conversations FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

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

GRANT SELECT, INSERT, UPDATE, DELETE ON public.bird_journal_entries TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_conversations TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.ai_messages TO authenticated;
