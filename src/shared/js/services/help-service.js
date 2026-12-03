import supabase, { formatSupabaseError } from '../supabase.js';

export async function fetchHelpArticles() {
  const { data, error } = await supabase
    .from('help_articles')
    .select('*')
    .eq('is_published', true)
    .order('sort_order', { ascending: true });

  if (error) {
    return { data: [], error: formatSupabaseError(error, 'Unable to load Help Center articles.') };
  }
  return { data: data || [], error: null };
}
