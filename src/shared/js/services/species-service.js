import supabase, { formatSupabaseError } from '../supabase.js';

export function getBirdImageUrl(imagePath) {
  if (!imagePath) return '';
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  const { data } = supabase.storage.from('bird-images').getPublicUrl(imagePath);
  return data?.publicUrl || '';
}

export async function fetchPublishedSpecies() {
  const { data, error } = await supabase
    .from('species')
    .select('*')
    .eq('is_published', true)
    .order('common_name', { ascending: true });

  if (error) {
    return { data: [], error: formatSupabaseError(error, 'Unable to load bird species. Please try again.') };
  }
  return { data: data || [], error: null };
}

export async function fetchSpeciesById(id) {
  if (!id) {
    return { data: null, error: 'No species identifier was provided.' };
  }
  const { data, error } = await supabase
    .from('species')
    .select('*')
    .eq('id', id)
    .eq('is_published', true)
    .maybeSingle();

  if (error) {
    return { data: null, error: formatSupabaseError(error, 'Unable to load species details.') };
  }
  if (!data) {
    return { data: null, error: 'This bird species record could not be found or is not published.' };
  }
  return { data, error: null };
}
