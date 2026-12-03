import supabase from '../supabase.js';
import { getProfileByUserId, onAuthStateChange } from './auth-service.js';

export async function verifyAdminAccess() {
  try {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr) {
      return { status: 'error', message: 'Unable to verify your session. Please try again.' };
    }
    const session = sessionData?.session;
    if (!session) {
      return { status: 'unauthenticated' };
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user) {
      return { status: 'error', message: 'Unable to verify user identity. Please check your connection.' };
    }

    const user = userData.user;
    if (session.user?.id && session.user.id !== user.id) {
      return { status: 'unauthenticated' };
    }

    const [adminTableRes, profile] = await Promise.all([
      supabase.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle(),
      getProfileByUserId(user.id),
    ]);

    if (!adminTableRes.error) {
      if (adminTableRes.data && adminTableRes.data.user_id === user.id) {
        return { status: 'authorized', session, user, profile };
      }
      return {
        status: 'forbidden',
        user,
        profile,
        message: 'You are signed in, but you are not authorized as an administrator.',
      };
    }

    if (!profile) {
      return {
        status: 'error',
        message: 'Unable to verify administrator profile permissions right now.',
      };
    }

    if (profile.id !== user.id || String(profile.role || '').toLowerCase() !== 'admin') {
      return {
        status: 'forbidden',
        user,
        profile,
        message: 'You are signed in, but you are not authorized as an administrator.',
      };
    }

    return { status: 'authorized', session, user, profile };
  } catch (err) {
    console.error('Admin verification check error:', err);
    return { status: 'error', message: 'Network error while verifying administrator access.' };
  }
}

export async function guardAdminPage({ onLoading, onAuthorized, onUnauthenticated, onForbidden, onError }) {
  onLoading?.(true);
  try {
    const result = await verifyAdminAccess();
    if (result.status === 'authorized') {
      await onAuthorized?.(result);
    } else if (result.status === 'unauthenticated') {
      onUnauthenticated?.();
    } else if (result.status === 'forbidden') {
      onForbidden?.(result.message);
    } else {
      onError?.(result.message);
    }
    return result;
  } finally {
    onLoading?.(false);
  }
}

export function subscribeAdminAuth(onSignedOut) {
  return onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      onSignedOut?.();
    }
  });
}
