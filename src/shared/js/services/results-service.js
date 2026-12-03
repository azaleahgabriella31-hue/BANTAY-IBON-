import supabase, { formatSupabaseError } from '../supabase.js';
import { resolveQuizAttemptAnswers } from '../utils/pure-logic.js';

export async function fetchUserQuizAttempts(userId) {
  if (!userId) return { data: [], error: null };
  const { data, error } = await supabase
    .from('quiz_attempts')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    return { data: [], error: formatSupabaseError(error, 'Unable to load quiz attempts.') };
  }
  return { data: data || [], error: null };
}

export async function fetchQuizAttemptDetail(attemptId, userId) {
  if (!attemptId || !userId) {
    return { attempt: null, answers: [], error: 'Missing quiz attempt identifier.' };
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (token) {
      const resp = await fetch(`/api/quiz-attempt-review?attemptId=${encodeURIComponent(attemptId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.attempt && json.attempt.user_id === userId) {
          return {
            attempt: json.attempt,
            answers: Array.isArray(json.answers) ? json.answers : [],
            error: null,
          };
        }
      }
    }
  } catch {
    // Fall back to direct Supabase queries below
  }

  const { data: attempt, error: aErr } = await supabase
    .from('quiz_attempts')
    .select('*')
    .eq('id', attemptId)
    .eq('user_id', userId)
    .maybeSingle();

  if (aErr) {
    return { attempt: null, answers: [], error: formatSupabaseError(aErr, 'Unable to load quiz result.') };
  }
  if (!attempt) {
    return { attempt: null, answers: [], error: 'Quiz attempt not found.' };
  }

  const { data: rawAnswers, error: ansErr } = await supabase
    .from('quiz_attempt_answers')
    .select('*, quiz_questions(id, question_text, difficulty, species_id, explanation)')
    .eq('attempt_id', attemptId)
    .order('created_at', { ascending: true });

  if (ansErr) {
    return { attempt, answers: [], error: formatSupabaseError(ansErr, 'Unable to load answer review.') };
  }

  const answersList = rawAnswers || [];
  const questionIds = [...new Set(answersList.map((a) => a.question_id).filter(Boolean))];
  if (questionIds.length === 0) {
    return { attempt, answers: [], error: null };
  }

  const [optRes, keyRes, spRes] = await Promise.all([
    supabase
      .from('quiz_options')
      .select('id, question_id, option_text, sort_order')
      .in('question_id', questionIds)
      .order('sort_order', { ascending: true }),
    supabase
      .from('quiz_answer_keys')
      .select('question_id, correct_option_id')
      .in('question_id', questionIds),
    supabase
      .from('species')
      .select('id, common_name, scientific_name'),
  ]);

  const resolved = resolveQuizAttemptAnswers({
    answers: answersList,
    questions: answersList.map((a) => a.quiz_questions).filter(Boolean),
    options: optRes.data || [],
    answerKeys: keyRes.data || [],
    speciesList: spRes.data || [],
  });

  return { attempt, answers: resolved, error: null };
}
