import { escapeHtml } from '../shared/js/utils/pure-logic.js';
import {
  getAdminThemeToggleMeta,
  getNextAdminTheme,
  getUserInitials,
  normalizeAdminTheme,
} from '../shared/js/utils/admin-logic.js';
import { logoutUser } from '../shared/js/auth/auth-service.js';
import { guardAdminPage, subscribeAdminAuth } from '../shared/js/auth/admin-auth.js';
import { renderBrandMark } from '../shared/js/components/brand-mark.js';
import { openModal, closeModal } from '../shared/js/components/modal.js';
import { showToast } from '../shared/js/components/toast.js';

const ADMIN_THEME_KEY = 'bantay_ibon_admin_theme';

const THEME_ICONS = {
  moon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  sun: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
};

function getSavedAdminTheme() {
  try {
    return normalizeAdminTheme(window.localStorage.getItem(ADMIN_THEME_KEY));
  } catch {
    return 'dark';
  }
}

function updateAdminThemeButtons(activeTheme) {
  const meta = getAdminThemeToggleMeta(activeTheme);
  const iconSvg = meta.isDark ? THEME_ICONS.moon : THEME_ICONS.sun;

  document.querySelectorAll('[data-admin-theme-toggle]').forEach((btn) => {
    const format = btn.getAttribute('data-theme-format') === 'short' ? 'shortLabel' : 'fullLabel';
    btn.setAttribute('aria-label', meta.ariaLabel);
    btn.setAttribute('aria-pressed', meta.ariaPressed);

    const iconEl = btn.querySelector('[data-admin-theme-icon]');
    if (iconEl) iconEl.innerHTML = iconSvg;

    const labelEl = btn.querySelector('[data-admin-theme-label]');
    if (labelEl) labelEl.textContent = meta[format];

    const hintEl = btn.querySelector('[data-admin-theme-hint]');
    if (hintEl) hintEl.textContent = meta.isDark ? 'Switch' : 'Switch';
  });
}

function applyAdminTheme(theme, { persist = true } = {}) {
  const normalized = normalizeAdminTheme(theme);
  document.documentElement.setAttribute('data-theme', normalized);
  if (persist) {
    try {
      window.localStorage.setItem(ADMIN_THEME_KEY, normalized);
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  }
  updateAdminThemeButtons(normalized);
  return normalized;
}

const ICONS = {
  dashboard:
    '<svg class="admin-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
  'species-management':
    '<svg class="admin-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 7h.01"/><path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20"/><path d="m20 7 2 .5-2 .5"/><path d="M10 18v3"/><path d="M14 17.75V21"/><path d="M7 18a6 6 0 0 0 3.84-10.61"/></svg>',
  'quiz-management':
    '<svg class="admin-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  'conservation-management':
    '<svg class="admin-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
  'contacts-management':
    '<svg class="admin-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  'laws-management':
    '<svg class="admin-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/></svg>',
  'help-management':
    '<svg class="admin-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>',
  'users-management':
    '<svg class="admin-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
};

const ADMIN_NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { key: 'dashboard', label: 'Overview', href: '/src/admin/dashboard/dashboard.html' },
    ],
  },
  {
    label: 'Archive & Learning',
    items: [
      { key: 'species-management', label: 'Species', href: '/src/admin/species-management/species-management.html' },
      { key: 'quiz-management', label: 'Quizzes', href: '/src/admin/quiz-management/quiz-management.html' },
    ],
  },
  {
    label: 'Conservation & Legal',
    items: [
      { key: 'conservation-management', label: 'Conservation', href: '/src/admin/conservation-management/conservation-management.html' },
      { key: 'contacts-management', label: 'Emergency Contacts', href: '/src/admin/contacts-management/contacts-management.html' },
      { key: 'laws-management', label: 'Wildlife Laws', href: '/src/admin/laws-management/laws-management.html' },
      { key: 'help-management', label: 'Help Center', href: '/src/admin/help-management/help-management.html' },
    ],
  },
  {
    label: 'Community',
    items: [
      { key: 'users-management', label: 'Users & Analytics', href: '/src/admin/users-management/users-management.html' },
    ],
  },
];

export async function mountAdminShell(activeKey, onReady) {
  document.documentElement.classList.add('admin-portal');
  document.body.classList.add('admin-portal');
  applyAdminTheme(getSavedAdminTheme(), { persist: false });

  const root = document.getElementById('admin-root');
  if (!root) return;

  root.innerHTML = `
    <div class="admin-gate-wrap">
      <div class="admin-gate-card" style="text-align:center;">
        <h2 style="margin-top:0; font-size:1.5rem;">Verifying Administrator Session...</h2>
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
        <div class="admin-gate-wrap">
          <div class="admin-gate-card">
            <h1 style="margin-top:0; font-size:1.75rem;">Administrator Authorization Required</h1>
            <p class="form-error" style="margin-top:16px;">${escapeHtml(message)}</p>
            <div style="margin-top:22px; display:flex; gap:10px; flex-wrap:wrap;">
              <a href="/src/pages/home/home.html" class="btn btn-secondary">Return to Public Site</a>
              <button type="button" id="admin-forbidden-signout" class="btn btn-ghost">Sign Out</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('admin-forbidden-signout')?.addEventListener('click', () => {
        openSignOutConfirmModal();
      });
    },
    onError: (message) => {
      root.innerHTML = `
        <div class="admin-gate-wrap">
          <div class="admin-gate-card">
            <h1 style="margin-top:0; font-size:1.65rem;">Unable to Verify Access</h1>
            <p class="form-error" style="margin-top:14px;">${escapeHtml(message)}</p>
            <div style="margin-top:20px; display:flex; gap:10px; flex-wrap:wrap;">
              <button type="button" class="btn btn-primary" onclick="window.location.reload()">Retry</button>
              <a href="/src/pages/login/login.html" class="btn btn-ghost">Sign In</a>
            </div>
          </div>
        </div>
      `;
    },
    onAuthorized: async (authResult) => {
      const displayName = authResult.profile?.full_name || authResult.user.email || 'Administrator';
      const email = authResult.user.email || 'admin@bantayibon.com';
      const initials = getUserInitials(displayName);

      root.innerHTML = `
        <div class="admin-shell">
          <div class="admin-sidebar-backdrop" id="admin-sidebar-backdrop" aria-hidden="true"></div>

          <aside class="admin-sidebar" id="admin-sidebar" aria-label="Administrator navigation">
            <div class="admin-brand-block">
              <a href="/src/admin/dashboard/dashboard.html" class="admin-brand-link">
                ${renderBrandMark()}
                <span class="admin-brand-text">
                  <span class="admin-brand-name">Bantay Ibon</span>
                  <span class="admin-brand-sub">Conservation Admin</span>
                </span>
              </a>
              <button type="button" class="admin-sidebar-close" id="admin-sidebar-close" aria-label="Close navigation menu">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
              </button>
            </div>

            <nav class="admin-nav-groups" aria-label="Admin sections">
              ${ADMIN_NAV_GROUPS.map(
                (group) => `
                <div class="admin-nav-group">
                  <div class="admin-nav-group__label">${escapeHtml(group.label)}</div>
                  <div class="admin-nav">
                    ${group.items
                      .map(
                        (item) => `
                      <a href="${item.href}" class="admin-nav__link" ${item.key === activeKey ? 'aria-current="page"' : ''}>
                        ${ICONS[item.key] || ''}
                        <span>${escapeHtml(item.label)}</span>
                      </a>
                    `
                      )
                      .join('')}
                  </div>
                </div>
              `
              ).join('')}
            </nav>

            <div class="admin-sidebar__footer">
              <div class="admin-profile-card">
                <div class="admin-profile-avatar" aria-hidden="true">${escapeHtml(initials)}</div>
                <div class="admin-profile-meta">
                  <div class="admin-profile-name">${escapeHtml(displayName)}</div>
                  <div class="admin-profile-role">${escapeHtml(email)}</div>
                </div>
              </div>
              <button
                type="button"
                class="admin-theme-toggle"
                data-admin-theme-toggle
                data-theme-format="full"
                aria-label="Switch to Light mode"
                aria-pressed="true"
              >
                <span class="admin-theme-toggle__main">
                  <span class="admin-theme-toggle__icon" data-admin-theme-icon aria-hidden="true">${THEME_ICONS.moon}</span>
                  <span data-admin-theme-label>Dark Mode</span>
                </span>
                <span class="admin-theme-toggle__hint" data-admin-theme-hint>Switch</span>
              </button>
              <div class="admin-sidebar-actions">
                <a href="/src/pages/home/home.html" class="btn btn-sm btn-ghost">Public Site</a>
                <button type="button" id="admin-signout-btn" class="btn btn-sm btn-secondary">Sign Out</button>
              </div>
            </div>
          </aside>

          <div class="admin-workspace">
            <header class="admin-mobile-bar">
              <a href="/src/admin/dashboard/dashboard.html" class="admin-brand-link">
                ${renderBrandMark()}
                <span class="admin-brand-name" style="font-size:1.12rem;">Bantay Ibon</span>
              </a>
              <div class="admin-mobile-bar__actions">
                <button
                  type="button"
                  class="admin-mobile-theme-btn"
                  data-admin-theme-toggle
                  data-theme-format="short"
                  aria-label="Switch to Light mode"
                  aria-pressed="true"
                >
                  <span class="admin-theme-toggle__icon" data-admin-theme-icon aria-hidden="true">${THEME_ICONS.moon}</span>
                  <span data-admin-theme-label>Dark</span>
                </button>
                <button
                  type="button"
                  class="admin-mobile-menu-btn"
                  id="admin-mobile-toggle"
                  aria-controls="admin-sidebar"
                  aria-expanded="false"
                  aria-label="Open navigation menu"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
                  <span>Menu</span>
                </button>
              </div>
            </header>

            <main class="admin-main" id="admin-main-content"></main>
          </div>
        </div>
      `;

      const sidebar = document.getElementById('admin-sidebar');
      const backdrop = document.getElementById('admin-sidebar-backdrop');
      const mobileToggle = document.getElementById('admin-mobile-toggle');
      const closeBtn = document.getElementById('admin-sidebar-close');

      const setDrawerOpen = (open) => {
        if (!sidebar || !backdrop || !mobileToggle) return;
        sidebar.classList.toggle('is-open', open);
        backdrop.classList.toggle('is-open', open);
        mobileToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      };

      mobileToggle?.addEventListener('click', () => setDrawerOpen(true));
      closeBtn?.addEventListener('click', () => setDrawerOpen(false));
      backdrop?.addEventListener('click', () => setDrawerOpen(false));
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebar?.classList.contains('is-open')) {
          setDrawerOpen(false);
        }
      });

      updateAdminThemeButtons(getSavedAdminTheme());
      document.querySelectorAll('[data-admin-theme-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextTheme = getNextAdminTheme(document.documentElement.getAttribute('data-theme'));
          applyAdminTheme(nextTheme);
        });
      });

      document.getElementById('admin-signout-btn')?.addEventListener('click', () => {
        openSignOutConfirmModal();
      });

      const contentEl = document.getElementById('admin-main-content');
      await onReady(contentEl, authResult);
    },
  });
}

function openSignOutConfirmModal() {
  openModal({
    title: 'Confirm Sign Out',
    bodyHtml: `
      <p style="margin:0; color:var(--adm-ivory-muted); line-height:1.6;">
        Are you sure you want to sign out of the Bantay Ibon Administrator Portal?
      </p>
      <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:22px;">
        <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
        <button type="button" id="confirm-admin-signout-btn" class="btn btn-danger">Sign Out</button>
      </div>
    `,
  });

  document.getElementById('confirm-admin-signout-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Signing out...';
    try {
      await logoutUser();
      closeModal();
      window.location.replace('/src/pages/login/login.html');
    } catch (err) {
      showToast(err.message || 'Unable to sign out.', 'error');
      btn.disabled = false;
      btn.textContent = 'Sign Out';
    }
  });
}
