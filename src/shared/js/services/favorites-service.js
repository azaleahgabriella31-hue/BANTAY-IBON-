import supabase, { formatSupabaseError } from '../supabase.js';
import { shouldHandleFavoriteBroadcast } from '../utils/pure-logic.js';

export async function fetchUserFavorites(userId) {
  if (!userId) return { data: [], error: null };
  const { data, error } = await supabase
    .from('favorites')
    .select('id, user_id, species_id, created_at, species(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    return { data: [], error: formatSupabaseError(error, 'Unable to load your favorite species.') };
  }
  return { data: data || [], error: null };
}

export async function fetchFavoriteSpeciesIds(userId) {
  if (!userId) return new Set();
  const { data, error } = await supabase
    .from('favorites')
    .select('species_id')
    .eq('user_id', userId);

  if (error || !data) return new Set();
  return new Set(data.map((row) => row.species_id));
}

const FAVORITES_SYNC_CHANNEL = 'bantay-ibon-favorites-sync';
const FAVORITES_SYNC_KEY = 'bantay_ibon_favorites_updated_at';
const FAVORITE_TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab_${Date.now()}_${Math.random().toString(36).slice(2)}`;

export function broadcastFavoriteUpdate(speciesId, isFavorited) {
  if (typeof window === 'undefined') return;
  const payload = { speciesId, isFavorited, senderId: FAVORITE_TAB_ID, ts: Date.now() };
  try {
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(FAVORITES_SYNC_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // ignore BroadcastChannel errors
  }
  try {
    window.localStorage.setItem(FAVORITES_SYNC_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function subscribeFavoriteUpdates(onChange) {
  if (typeof window === 'undefined' || typeof onChange !== 'function') return () => {};
  let ch = null;
  try {
    if ('BroadcastChannel' in window) {
      ch = new BroadcastChannel(FAVORITES_SYNC_CHANNEL);
      ch.addEventListener('message', (event) => {
        const payload = event.data || null;
        if (!shouldHandleFavoriteBroadcast(payload, FAVORITE_TAB_ID)) return;
        onChange(payload);
      });
    }
  } catch {
    ch = null;
  }

  const onStorage = (event) => {
    if (event.key !== FAVORITES_SYNC_KEY || !event.newValue) return;
    try {
      const payload = JSON.parse(event.newValue);
      if (!shouldHandleFavoriteBroadcast(payload, FAVORITE_TAB_ID)) return;
      onChange(payload);
    } catch {
      onChange(null);
    }
  };

  const onPageShow = (event) => {
    if (event.persisted) {
      onChange({ fromPageShow: true });
    }
  };

  window.addEventListener('storage', onStorage);
  window.addEventListener('pageshow', onPageShow);

  return () => {
    ch?.close();
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('pageshow', onPageShow);
  };
}

export async function addFavorite(userId, speciesId) {
  if (!userId || !speciesId) {
    throw new Error('Unable to save this species to your favorites.');
  }
  const { data, error } = await supabase
    .from('favorites')
    .upsert(
      { user_id: userId, species_id: speciesId },
      { onConflict: 'user_id,species_id', ignoreDuplicates: true }
    )
    .select()
    .maybeSingle();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Unable to save this species to your favorites.'));
  }
  broadcastFavoriteUpdate(speciesId, true);
  return data || { user_id: userId, species_id: speciesId };
}

export async function removeFavorite(userId, speciesId) {
  if (!userId || !speciesId) {
    throw new Error('Unable to remove this species from favorites.');
  }
  const { error } = await supabase
    .from('favorites')
    .delete()
    .eq('user_id', userId)
    .eq('species_id', speciesId);

  if (error) {
    throw new Error(formatSupabaseError(error, 'Unable to remove this species from favorites.'));
  }
  broadcastFavoriteUpdate(speciesId, false);
}

