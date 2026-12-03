import { getCurrentUserContext } from './auth-service.js';
import { verifyAdminAccess } from './admin-auth.js';

export async function requireAuth(options = {}) {
  const { redirectTo = '/src/pages/login/login.html' } = options;
  const context = await getCurrentUserContext();
  if (!context.session || !context.user) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.replace(`${redirectTo}?next=${next}`);
    return null;
  }
  return context;
}

export function resolveSafeNextUrl(rawNext) {
  if (!rawNext || typeof rawNext !== 'string') return null;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.origin !== window.location.origin) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export async function redirectIfAuthenticated(defaultUrl = '/src/pages/home/home.html') {
  const context = await getCurrentUserContext();
  if (context.session && context.user) {
    const params = new URLSearchParams(window.location.search);
    const safeNext = resolveSafeNextUrl(params.get('next'));
    const adminCheck = await verifyAdminAccess().catch(() => ({ status: 'error' }));
    const isAdmin = adminCheck?.status === 'authorized';
    if (safeNext && (!safeNext.startsWith('/src/admin/') || isAdmin)) {
      window.location.replace(safeNext);
      return true;
    }
    window.location.replace(isAdmin ? '/src/admin/dashboard/dashboard.html' : defaultUrl);
    return true;
  }
  return false;
}
