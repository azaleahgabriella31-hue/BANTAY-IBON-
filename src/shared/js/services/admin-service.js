import supabase, { formatSupabaseError } from '../supabase.js';
import { validateUploadFile } from '../utils/pure-logic.js';
import { countRegularRegisteredUsers } from '../utils/admin-logic.js';

export async function fetchRegularUsersCount() {
  const pageSize = 1000;
  const [firstProfilesRes, adminTableRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, role', { count: 'exact' })
      .order('id', { ascending: true })
      .range(0, pageSize - 1),
    supabase.from('admin_users').select('user_id'),
  ]);

  if (firstProfilesRes.error) return null;

  const allProfiles = [...(firstProfilesRes.data || [])];
  const totalCount =
    typeof firstProfilesRes.count === 'number' ? firstProfilesRes.count : allProfiles.length;

  while (allProfiles.length < totalCount) {
    const from = allProfiles.length;
    const to = from + pageSize - 1;
    const { data: nextPage, error: nextErr } = await supabase
      .from('profiles')
      .select('id, role')
      .order('id', { ascending: true })
      .range(from, to);
    if (nextErr || !Array.isArray(nextPage) || nextPage.length === 0) break;
    allProfiles.push(...nextPage);
  }

  const adminUserIds =
    !adminTableRes.error && Array.isArray(adminTableRes.data)
      ? adminTableRes.data.map((row) => row.user_id).filter(Boolean)
      : [];

  return countRegularRegisteredUsers(allProfiles, adminUserIds);
}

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
    totalConservation,
    totalContacts,
    totalLaws,
    totalHelp,
  ] = await Promise.all([
    safeCount('species', (q) => q.eq('is_published', true)),
    safeCount('species'),
    safeCount('quiz_questions'),
    fetchRegularUsersCount(),
    safeCount('conservation_resources'),
    safeCount('emergency_contacts'),
    safeCount('wildlife_laws'),
    safeCount('help_articles'),
  ]);

  const { data: recentSpecies } = await supabase
    .from('species')
    .select('id, common_name, scientific_name, conservation_status, is_published, created_at')
    .order('created_at', { ascending: false })
    .limit(30);

  return {
    publishedSpecies,
    totalSpecies,
    totalQuizQuestions,
    totalUsers,
    totalConservation,
    totalContacts,
    totalLaws,
    totalHelp,
    recentSpecies: recentSpecies || [],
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

export async function adminListSpeciesOptions() {
  const { data, error } = await supabase
    .from('species')
    .select('id, common_name, scientific_name, conservation_status, is_published')
    .order('common_name', { ascending: true });
  if (error) {
    return {
      data: [],
      error: formatSupabaseError(error, 'Unable to load the species list. Please try again.'),
    };
  }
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
  const speciesIds = [...new Set((questions || []).map((q) => q.species_id).filter(Boolean))];
  let options = [];
  let keys = [];
  let speciesRows = [];
  if (qIds.length > 0) {
    const [optRes, keyRes, spRes] = await Promise.all([
      supabase.from('quiz_options').select('*').in('question_id', qIds).order('sort_order', { ascending: true }),
      supabase.from('quiz_answer_keys').select('*').in('question_id', qIds),
      speciesIds.length > 0
        ? supabase.from('species').select('id, common_name, scientific_name').in('id', speciesIds)
        : Promise.resolve({ data: [] }),
    ]);
    options = optRes.data || [];
    keys = keyRes.data || [];
    speciesRows = spRes.data || [];
  }

  const optMap = new Map();
  for (const o of options) {
    if (!optMap.has(o.question_id)) optMap.set(o.question_id, []);
    optMap.get(o.question_id).push(o);
  }
  const keyMap = new Map(keys.map((k) => [k.question_id, k]));
  const speciesMap = new Map(speciesRows.map((s) => [s.id, s]));

  return {
    data: (questions || []).map((q) => {
      const sp = q.species_id ? speciesMap.get(q.species_id) : null;
      return {
        ...q,
        species_name: sp?.common_name || null,
        species_scientific_name: sp?.scientific_name || null,
        options: optMap.get(q.id) || [],
        answer_key: keyMap.get(q.id) || null,
      };
    }),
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
  const [profilesRes, attemptsRes, adminTableRes, sessionRes] = await Promise.all([
    supabase.from('profiles').select('*').order('created_at', { ascending: false }),
    supabase.from('quiz_attempts').select('id, user_id').order('created_at', { ascending: false }),
    supabase.from('admin_users').select('user_id'),
    supabase.auth.getSession(),
  ]);

  if (profilesRes.error) {
    return {
      users: [],
      attempts: [],
      adminUserIds: [],
      activityCountsByUser: {},
      error: formatSupabaseError(profilesRes.error, 'Unable to load user accounts.'),
    };
  }

  const adminUserIds =
    !adminTableRes.error && Array.isArray(adminTableRes.data)
      ? adminTableRes.data.map((row) => row.user_id).filter(Boolean)
      : [];

  let activityCountsByUser = {};
  const token = sessionRes?.data?.session?.access_token;
  if (token) {
    try {
      const resp = await fetch('/api/admin/user-activity-counts', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.countsByUser && typeof json.countsByUser === 'object') {
          activityCountsByUser = json.countsByUser;
        }
      }
    } catch {
      // Fall back to locally computed attempt counts if helper endpoint is unreachable
    }
  }

  return {
    users: profilesRes.data || [],
    attempts: attemptsRes.data || [],
    adminUserIds,
    activityCountsByUser,
    error: null,
  };
}
