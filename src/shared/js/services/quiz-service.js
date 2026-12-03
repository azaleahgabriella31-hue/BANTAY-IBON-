import supabase, { formatSupabaseError } from '../supabase.js';

export async function fetchQuizCountsByDifficulty() {
  const { data, error } = await supabase
    .from('quiz_questions')
    .select('id, difficulty')
    .eq('is_active', true);

  if (error) {
    return {
      counts: { easy: 0, medium: 0, hard: 0 },
      error: formatSupabaseError(error, 'Unable to load quiz availability.'),
    };
  }

  const counts = { easy: 0, medium: 0, hard: 0 };
  for (const row of data || []) {
    const key = String(row.difficulty || '').toLowerCase();
    if (key in counts) counts[key] += 1;
  }
  return { counts, error: null };
}

export async function fetchActiveQuizQuestions(difficulty) {
  const diff = String(difficulty || 'easy').toLowerCase();
  const { data: questions, error: qErr } = await supabase
    .from('quiz_questions')
    .select('id, question_text, question_type, difficulty, created_at')
    .eq('difficulty', diff)
    .eq('is_active', true)
    .order('created_at', { ascending: true });

  if (qErr) {
    return { data: [], error: formatSupabaseError(qErr, 'Unable to load quiz questions.') };
  }
  if (!questions || questions.length === 0) {
    return { data: [], error: null };
  }

  const qIds = questions.map((q) => q.id);
  const { data: options, error: oErr } = await supabase
    .from('quiz_options')
    .select('id, question_id, option_text, sort_order')
    .in('question_id', qIds)
    .order('sort_order', { ascending: true });

  if (oErr) {
    return { data: [], error: formatSupabaseError(oErr, 'Unable to load quiz answer choices.') };
  }

  const optionsByQ = new Map();
  for (const opt of options || []) {
    if (!optionsByQ.has(opt.question_id)) optionsByQ.set(opt.question_id, []);
    optionsByQ.get(opt.question_id).push(opt);
  }

  const combined = questions.map((q) => ({
    ...q,
    options: optionsByQ.get(q.id) || [],
  }));

  return { data: combined, error: null };
}

/**
 * Calls the authoritative Supabase PostgreSQL quiz grading RPC function.
 * Never calculates final quiz scores exclusively in frontend JavaScript.
 */
export async function submitQuizAttempt({ difficulty, answers }) {
  const payload = {
    p_difficulty: String(difficulty || 'easy').toLowerCase(),
    p_answers: answers,
  };

  // Primary RPC name
  let { data, error } = await supabase.rpc('submit_quiz_attempt', payload);

  // Fallback RPC signature check if named grade_quiz in database
  if (error && (error.code === 'PGRST202' || String(error.message || '').includes('Could not find'))) {
    const retry = await supabase.rpc('grade_quiz', payload);
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    throw new Error(
      formatSupabaseError(
        error,
        'Unable to grade and save your quiz submission. Please ensure you are signed in and try again.'
      )
    );
  }
  return data;
}
