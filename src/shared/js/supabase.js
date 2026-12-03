import { createClient } from '@supabase/supabase-js';
import { normalizeSupabaseUrl } from './utils/pure-logic.js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseUrl = normalizeSupabaseUrl(rawUrl);
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Supabase environment variables are missing.');
}

const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export { supabaseUrl, supabaseAnonKey };

export function formatSupabaseError(error, fallback = 'Unable to load records right now. Please try again.') {
  if (!error) return fallback;
  const code = String(error.code || '');
  const msg = String(error.message || '');
  if (code === '42501' || msg.toLowerCase().includes('permission denied')) {
    return 'Public database access is currently restricted by Supabase table permissions. Please verify database grants or sign in.';
  }
  if (code === 'PGRST116') {
    return 'The requested record could not be found.';
  }
  if (msg.toLowerCase().includes('fetch') || msg.toLowerCase().includes('network')) {
    return 'Network error while connecting to Supabase. Please check your connection and try again.';
  }
  return fallback;
}

export default supabase;
