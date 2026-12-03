import { escapeHtml } from '../shared/js/utils/pure-logic.js';
import { initTheme, getSavedTheme, updateThemeButtons } from '../shared/js/services/theme-service.js';
import { logoutUser } from '../shared/js/auth/auth-service.js';
import { guardAdminPage, subscribeAdminAuth } from '../shared/js/auth/admin-auth.js';
import { renderBrandMark } from '../shared/js/components/brand-mark.js';
import { showToast } from '../shared/js/components/toast.js';

const ADMIN_NAV = [
  { key: 'dashboard', label: 'Overview', href: '/src/admin/dashboard/dashboard.html' },
  { key: 'species-management', label: 'Species', href: '/src/admin/species-management/species-management.html' },
  { key: 'quiz-management', label: 'Quizzes', href: '/src/admin/quiz-management/quiz-management.html' },
  { key: 'results-management', label: 'Quiz Results', href: '/src/admin/results-management/results-management.html' },
  { key: 'conservation-management', label: 'Conservation', href: '/src/admin/conservation-management/conservation-management.html' },
  { key: 'contacts-management', label: 'Emergency Contacts', href: '/src/admin/contacts-management/contacts-management.html' },
  { key: 'laws-management', label: 'Wildlife Laws', href: '/src/admin/laws-management/laws-management.html' },
  { key: 'help-management', label: 'Help Center', href: '/src/admin/help-management/help-management.html' },
  { key: 'users-management', label: 'Users & Analytics', href: '/src/admin/users-management/users-management.html' },
];

export async function mountAdminShell(activeKey, onReady) {
  initTheme();
  const root = document.getElementById('admin-root');
  if (!root) return;

  root.innerHTML = `
    <div class="container" style="padding-block:64px; max-width:540px;">
      <div class="atlas-panel" style="text-align:center;">
        <p class="eyebrow">Administrator Verification</p>
        <h2 style="margin-top:8px;">Verifying Administrator Session...</h2>
        <p class="form-hint" style="margin-top:8px;">Checking your Supabase session and profile permissions.</p>
      </div>
    </div>
  `;

  subscribeAdminAuth(() => {
    window.location.replace('/src/pages/login/login.html');
  });

  await guardAdminPage({
    onUnauthenticated: () => {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.replace(`/src/pages/login/login.html?next=${next}`);
    },
    onForbidden: (message) => {
      root.innerHTML = `
        <div class="container" style="padding-block:64px; max-width:560px;">
          <div class="atlas-panel">
            <p class="eyebrow">Access Restricted</p>
            <h1 style="margin-top:8px; font-size:1.6rem;">Administrator Authorization Required</h1>
            <p class="form-error" style="margin-top:14px;">${escapeHtml(message)}</p>
            <div style="margin-top:20px; display:flex; gap:10px; flex-wrap:wrap;">
              <a href="/src/pages/home/home.html" class="btn btn-secondary">Return to Public Site</a>
              <button type="button" id="admin-forbidden-signout" class="btn btn-ghost">Sign Out</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('admin-forbidden-signout')?.addEventListener('click', async () => {
        await logoutUser().catch(() => {});
        window.location.replace('/src/pages/login/login.html');
      });
    },
    onError: (message) => {
      root.innerHTML = `
        <div class="container" style="padding-block:64px; max-width:560px;">
          <div class="atlas-panel">
            <h1 style="font-size:1.5rem;">Unable to Verify Access</h1>
            <p class="form-error" style="margin-top:12px;">${escapeHtml(message)}</p>
            <div style="margin-top:18px; display:flex; gap:10px;">
              <button type="button" class="btn btn-primary" onclick="window.location.reload()">Retry</button>
              <a href="/src/pages/login/login.html" class="btn btn-ghost">Sign In</a>
            </div>
          </div>
        </div>
      `;
    },
    onAuthorized: async (authResult) => {
      const displayName = authResult.profile?.full_name || authResult.user.email || 'Administrator';
      root.innerHTML = `
        <div class="admin-shell">
          <aside class="admin-sidebar" aria-label="Administrator navigation">
            <div>
              <a href="/src/admin/dashboard/dashboard.html" class="site-brand">
                ${renderBrandMark()}
                <span>Bantay Ibon</span>
              </a>
              <p class="form-hint" style="margin-top:4px;">Admin · ${escapeHtml(displayName)}</p>
            </div>

            <nav class="admin-nav">
              ${ADMIN_NAV.map(
                (item) => `
                <a href="${item.href}" class="admin-nav__link" ${item.key === activeKey ? 'aria-current="page"' : ''}>
                  ${escapeHtml(item.label)}
                </a>
              `
              ).join('')}
            </nav>

            <div style="margin-top:auto; display:flex; flex-direction:column; gap:8px; padding-top:16px; border-top:1px solid var(--line);">
              <button type="button" class="theme-toggle" data-theme-toggle style="justify-content:center;">
                <svg data-theme-icon viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"></svg>
                <span data-theme-label>${getSavedTheme() === 'dark' ? 'Dark' : 'Light'}</span>
              </button>
              <a href="/src/pages/home/home.html" class="btn btn-sm btn-ghost">Public Website</a>
              <button type="button" id="admin-signout-btn" class="btn btn-sm btn-secondary">Sign Out</button>
            </div>
          </aside>

          <main class="admin-main" id="admin-main-content"></main>
        </div>
      `;

      updateThemeButtons(getSavedTheme());
      document.getElementById('admin-signout-btn')?.addEventListener('click', async () => {
        try {
          await logoutUser();
          window.location.replace('/src/pages/login/login.html');
        } catch (err) {
          showToast(err.message || 'Unable to sign out.', 'error');
        }
      });

      const contentEl = document.getElementById('admin-main-content');
      await onReady(contentEl, authResult);
    },
  });
}
