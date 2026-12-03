import supabase, { formatSupabaseError } from '../supabase.js';

export async function fetchWildlifeLaws() {
  const { data, error } = await supabase
    .from('wildlife_laws')
    .select('*')
    .eq('is_published', true)
    .order('created_at', { ascending: true });

  if (error) {
    return { data: [], error: formatSupabaseError(error, 'Unable to load Philippine wildlife laws.') };
  }
  return { data: data || [], error: null };
}
