import supabase, { formatSupabaseError } from '../supabase.js';

export async function fetchEmergencyContacts() {
  const { data, error } = await supabase
    .from('emergency_contacts')
    .select('*')
    .eq('is_published', true)
    .order('organization', { ascending: true });

  if (error) {
    return { data: [], error: formatSupabaseError(error, 'Unable to load wildlife emergency contacts.') };
  }
  return { data: data || [], error: null };
}
