import supabase, { formatSupabaseError } from '../supabase.js';

export async function fetchConservationResources() {
  const { data, error } = await supabase
    .from('conservation_resources')
    .select('*')
    .eq('is_published', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    return { data: [], error: formatSupabaseError(error, 'Unable to load conservation resources.') };
  }
  return { data: data || [], error: null };
}
