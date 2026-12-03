import supabase, { formatSupabaseError } from '../supabase.js';
import { resolveQuizAttemptAnswers, validateUploadFile } from '../utils/pure-logic.js';

export async function fetchDashboardOverviewStats() {
  const safeCount = async (table, filterFn = null) => {
    let q = supabase.from(table).select('id', { count: 'exact', head: true });
    if (filterFn) q = filterFn(q);
    const { count, error } = await q;
    if (error) return null;
    return count ?? 0;
  };

  const [
    publishedSpecies,
    totalSpecies,
    totalQuizQuestions,
    totalUsers,
    totalQuizAttempts,
    totalConservation,
    totalContacts,
    totalLaws,
    totalHelp,
  ] = await Promise.all([
    safeCount('species', (q) => q.eq('is_published', true)),
    safeCount('species'),
    safeCount('quiz_questions'),
    safeCount('profiles'),
    safeCount('quiz_attempts'),
    safeCount('conservation_resources'),
    safeCount('emergency_contacts'),
    safeCount('wildlife_laws'),
    safeCount('help_articles'),
  ]);

  const { data: recentAttempts } = await supabase
    .from('quiz_attempts')
    .select('id, difficulty, score_percentage, total_questions, correct_answers, created_at')
    .order('created_at', { ascending: false })
    .limit(6);

  return {
    publishedSpecies,
    totalSpecies,
    totalQuizQuestions,
    totalUsers,
    totalQuizAttempts,
    totalConservation,
    totalContacts,
    totalLaws,
    totalHelp,
    recentAttempts: recentAttempts || [],
  };
}

// --- Species CRUD ---
export async function adminListSpecies() {
  const { data, error } = await supabase
    .from('species')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return { data: [], error: formatSupabaseError(error, 'Unable to load species records.') };
  return { data: data || [], error: null };
}

export async function adminUploadSpeciesImage(file) {
  const validation = validateUploadFile(file, { allowDocuments: false });
  if (!validation.valid) throw new Error(validation.error);
  const path = `species-${crypto.randomUUID()}.${validation.extension}`;
  const { error } = await supabase.storage
    .from('bird-images')
    .upload(path, file, { contentType: validation.mimeType, upsert: false });
  if (error) throw new Error(formatSupabaseError(error, 'Unable to upload species photograph.'));
  return path;
}

export async function adminRemoveSpeciesImage(imagePath) {
  if (!imagePath || /^https?:\/\//i.test(imagePath)) return;
  await supabase.storage.from('bird-images').remove([imagePath]);
}

export async function adminSaveSpecies(id, payload) {
  const query = id
    ? supabase.from('species').update(payload).eq('id', id).select().single()
    : supabase.from('species').insert(payload).select().single();
  const { data, error } = await query;
  if (error) throw new Error(formatSupabaseError(error, 'Unable to save species record.'));
  return data;
}

export async function adminDeleteSpecies(id) {
  const { error } = await supabase.from('species').delete().eq('id', id);
  if (error) throw new Error(formatSupabaseError(error, 'Unable to delete species record.'));
}

// --- Quiz Management CRUD ---
export async function adminListQuizQuestions() {
  const { data: questions, error: qErr } = await supabase
    .from('quiz_questions')
    .select('*')
    .order('created_at', { ascending: false });
  if (qErr) return { data: [], error: formatSupabaseError(qErr, 'Unable to load quiz questions.') };

  const qIds = (questions || []).map((q) => q.id);
  let options = [];
  let keys = [];
  if (qIds.length > 0) {
    const [optRes, keyRes] = await Promise.all([
      supabase.from('quiz_options').select('*').in('question_id', qIds).order('sort_order', { ascending: true }),
      supabase.from('quiz_answer_keys').select('*').in('question_id', qIds),
    ]);
    options = optRes.data || [];
    keys = keyRes.data || [];
  }

  const optMap = new Map();
  for (const o of options) {
    if (!optMap.has(o.question_id)) optMap.set(o.question_id, []);
    optMap.get(o.question_id).push(o);
  }
  const keyMap = new Map(keys.map((k) => [k.question_id, k]));

  return {
    data: (questions || []).map((q) => ({
      ...q,
      options: optMap.get(q.id) || [],
      answer_key: keyMap.get(q.id) || null,
    })),
    error: null,
  };
}

export async function adminSaveQuizQuestion({ id, questionPayload, optionsList, correctIndex }) {
  const qQuery = id
    ? supabase.from('quiz_questions').update(questionPayload).eq('id', id).select().single()
    : supabase.from('quiz_questions').insert(questionPayload).select().single();
  const { data: question, error: qErr } = await qQuery;
  if (qErr) throw new Error(formatSupabaseError(qErr, 'Unable to save quiz question.'));

  // Replace options cleanly
  await supabase.from('quiz_options').delete().eq('question_id', question.id);
  const toInsert = optionsList.map((text, idx) => ({
    question_id: question.id,
    option_text: text,
    sort_order: idx + 1,
  }));
  const { data: insertedOpts, error: oErr } = await supabase
    .from('quiz_options')
    .insert(toInsert)
    .select()
    .order('sort_order', { ascending: true });
  if (oErr) throw new Error(formatSupabaseError(oErr, 'Unable to save quiz options.'));

  const correctOption = insertedOpts[correctIndex] || insertedOpts[0];
  if (correctOption) {
    await supabase.from('quiz_answer_keys').delete().eq('question_id', question.id);
    const { error: kErr } = await supabase.from('quiz_answer_keys').insert({
      question_id: question.id,
      correct_option_id: correctOption.id,
    });
    if (kErr) throw new Error(formatSupabaseError(kErr, 'Unable to save quiz answer key.'));
  }

  return question;
}

export async function adminDeleteQuizQuestion(id) {
  const { error } = await supabase.from('quiz_questions').delete().eq('id', id);
  if (error) throw new Error(formatSupabaseError(error, 'Unable to delete quiz question.'));
}

// --- Quiz Results Management ---
export async function adminListQuizAttempts() {
  const { data, error } = await supabase
    .from('quiz_attempts')
    .select('*, profiles(id, full_name, email)')
    .order('created_at', { ascending: false });
  if (error) {
    const retry = await supabase.from('quiz_attempts').select('*').order('created_at', { ascending: false });
    if (retry.error) return { data: [], error: formatSupabaseError(retry.error, 'Unable to load quiz attempts.') };
    return { data: retry.data || [], error: null };
  }
  return { data: data || [], error: null };
}

export async function adminGetAttemptDetails(attemptId) {
  const { data: rawAnswers, error } = await supabase
    .from('quiz_attempt_answers')
    .select('*, quiz_questions(id, question_text, difficulty, species_id, explanation)')
    .eq('attempt_id', attemptId)
    .order('created_at', { ascending: true });
  if (error) return { data: [], error: formatSupabaseError(error, 'Unable to load attempt details.') };

  const answersList = rawAnswers || [];
  const questionIds = [...new Set(answersList.map((a) => a.question_id).filter(Boolean))];
  if (questionIds.length === 0) return { data: [], error: null };

  const [optRes, keyRes, spRes] = await Promise.all([
    supabase
      .from('quiz_options')
      .select('id, question_id, option_text, sort_order')
      .in('question_id', questionIds),
    supabase
      .from('quiz_answer_keys')
      .select('question_id, correct_option_id')
      .in('question_id', questionIds),
    supabase.from('species').select('id, common_name, scientific_name'),
  ]);

  const resolved = resolveQuizAttemptAnswers({
    answers: answersList,
    questions: answersList.map((a) => a.quiz_questions).filter(Boolean),
    options: optRes.data || [],
    answerKeys: keyRes.data || [],
    speciesList: spRes.data || [],
  });

  return { data: resolved, error: null };
}

// --- Generic Content CRUD Helpers ---
export async function adminListTable(table, orderCol = 'created_at', ascending = false) {
  const { data, error } = await supabase.from(table).select('*').order(orderCol, { ascending });
  if (error) return { data: [], error: formatSupabaseError(error, `Unable to load ${table}.`) };
  return { data: data || [], error: null };
}

export async function adminSaveTableRow(table, id, payload) {
  const query = id
    ? supabase.from(table).update(payload).eq('id', id).select().single()
    : supabase.from(table).insert(payload).select().single();
  const { data, error } = await query;
  if (error) throw new Error(formatSupabaseError(error, `Unable to save record in ${table}.`));
  return data;
}

export async function adminDeleteTableRow(table, id) {
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw new Error(formatSupabaseError(error, `Unable to delete record from ${table}.`));
}

// --- User Management & Registration Analytics ---
export async function adminListUsersAndAttempts() {
  const [profilesRes, attemptsRes] = await Promise.all([
    supabase.from('profiles').select('*').order('created_at', { ascending: false }),
    supabase.from('quiz_attempts').select('*').order('created_at', { ascending: false }),
  ]);

  if (profilesRes.error) {
    return {
      users: [],
      attempts: [],
      error: formatSupabaseError(profilesRes.error, 'Unable to load user accounts.'),
    };
  }

  return {
    users: profilesRes.data || [],
    attempts: attemptsRes.data || [],
    error: null,
  };
}
