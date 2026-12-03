import supabase, { formatSupabaseError } from '../supabase.js';
import { validateUploadFile } from '../utils/pure-logic.js';
import { optimizeBirdImageFile } from '../utils/image-optimizer.js';

export async function fetchJournalEntries(userId) {
  if (!userId) return { data: [], error: null };
  const { data, error } = await supabase
    .from('bird_journal_entries')
    .select('*, species(id, common_name, scientific_name, conservation_status)')
    .eq('user_id', userId)
    .order('observation_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    return { data: [], error: formatSupabaseError(error, 'Unable to load your bird journal entries.') };
  }
  return { data: data || [], error: null };
}

export async function countJournalEntries(userId) {
  if (!userId) return 0;
  const { count, error } = await supabase
    .from('bird_journal_entries')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  if (error) return 0;
  return count || 0;
}

export async function uploadJournalImage(userId, file) {
  const initialCheck = validateUploadFile(file, { allowDocuments: false });
  if (!initialCheck.valid) {
    throw new Error(initialCheck.error);
  }
  const processedFile = await optimizeBirdImageFile(file);
  const validation = validateUploadFile(processedFile, { allowDocuments: false });
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  const objectPath = `${userId}/journal-${crypto.randomUUID()}.${validation.extension}`;
  const { error } = await supabase.storage
    .from('bird-journal-uploads')
    .upload(objectPath, processedFile, {
      contentType: validation.mimeType,
      upsert: false,
    });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Your image could not be uploaded. Please try again.'));
  }
  return objectPath;
}

export async function getPrivateJournalImageUrl(imagePath) {
  if (!imagePath) return '';
  const { data, error } = await supabase.storage
    .from('bird-journal-uploads')
    .createSignedUrl(imagePath, 3600);
  if (error) return '';
  return data?.signedUrl || '';
}

export async function createJournalEntry(userId, payload) {
  const record = {
    user_id: userId,
    species_id: payload.species_id || null,
    common_name: String(payload.common_name || '').trim() || 'Unidentified Bird',
    scientific_name: payload.scientific_name ? String(payload.scientific_name).trim() : null,
    observation_date: payload.observation_date || new Date().toISOString().slice(0, 10),
    location: payload.location ? String(payload.location).trim() : null,
    description: payload.description ? String(payload.description).trim() : null,
    physical_characteristics: payload.physical_characteristics ? String(payload.physical_characteristics).trim() : null,
    behavior: payload.behavior ? String(payload.behavior).trim() : null,
    notes: payload.notes ? String(payload.notes).trim() : null,
    image_path: payload.image_path || null,
    ai_identification_result: payload.ai_identification_result || null,
    identification_status: payload.identification_status || 'unidentified',
  };

  const { data, error } = await supabase
    .from('bird_journal_entries')
    .insert(record)
    .select()
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Unable to save journal entry.'));
  }
  return data;
}

export async function updateJournalEntry(userId, entryId, payload) {
  const { data, error } = await supabase
    .from('bird_journal_entries')
    .update(payload)
    .eq('id', entryId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Unable to update journal entry.'));
  }
  return data;
}

export async function deleteJournalEntry(userId, entry) {
  if (entry?.image_path) {
    await supabase.storage.from('bird-journal-uploads').remove([entry.image_path]);
  }
  const { error } = await supabase
    .from('bird_journal_entries')
    .delete()
    .eq('id', entry.id)
    .eq('user_id', userId);

  if (error) {
    throw new Error(formatSupabaseError(error, 'Unable to delete journal entry.'));
  }
}
