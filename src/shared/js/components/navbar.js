import { escapeHtml } from '../utils/pure-logic.js';
import { getCurrentUserContext, logoutUser } from '../auth/auth-service.js';
import { verifyAdminAccess } from '../auth/admin-auth.js';
import { getSavedTheme, updateThemeButtons } from '../services/theme-service.js';
import { renderBrandMark } from './brand-mark.js';
import { showToast } from './toast.js';
import { openModal, closeModal } from './modal.js';

const NAV_LINKS = [
  { key: 'home', label: 'Home', href: '/src/pages/home/home.html' },
  { key: 'explore', label: 'Explore', href: '/src/pages/explore/explore.html' },
  { key: 'quizzes', label: 'Quizzes', href: '/src/pages/quizzes/quizzes.html' },
  { key: 'conservation', label: 'Conservation', href: '/src/pages/conservation/conservation.html' },
];

const RESOURCE_LINKS = [
  { key: 'emergency-contacts', label: 'Emergency Contacts', href: '/src/pages/emergency-contacts/emergency-contacts.html' },
  { key: 'laws', label: 'Laws & Regulations', href: '/src/pages/laws/laws.html' },
  { key: 'help-center', label: 'Help Center', href: '/src/pages/help-center/help-center.html' },
  { key: 'ai-chat', label: 'AI Chat', href: '/src/pages/ai-chat/ai-chat.html' },
];

const BRAND_MARK_HTML = renderBrandMark();

const ARROW_UP_RIGHT_SVG = `
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
    <path d="M7 17L17 7M9 7h8v8"/>
  </svg>
`;

export async function renderNavbar(activeKey = '') {
  const host = document.getElementById('site-header');
  if (!host) return { session: null, user: null, profile: null };

  const context = await getCurrentUserContext().catch(() => ({ session: null, user: null, profile: null }));
  const { user, profile } = context;
  const isAuthed = Boolean(user);
  let isVerifiedAdmin = false;
  if (isAuthed) {
    const adminCheck = await verifyAdminAccess().catch(() => ({ status: 'error' }));
    isVerifiedAdmin = adminCheck?.status === 'authorized';
  }
  const displayName = profile?.full_name || user?.user_metadata?.full_name || user?.email || 'Account';
  const currentTheme = getSavedTheme();

  const navLinksHtml = NAV_LINKS.map((link) => {
    const currentAttr = link.key === activeKey ? 'aria-current="page"' : '';
    return `<a href="${link.href}" class="site-nav__link" ${currentAttr}>${escapeHtml(link.label)}</a>`;
  }).join('');

  const resourceItemsHtml = RESOURCE_LINKS.map((item) => {
    return `<a href="${item.href}" class="nav-dropdown__item" role="menuitem">${escapeHtml(item.label)}</a>`;
  }).join('');

  const desktopAuthHtml = isAuthed
    ? `
      <div class="nav-dropdown">
        <button type="button" class="nav-cta-btn" data-dropdown-toggle="account-menu" aria-expanded="false" aria-haspopup="menu">
          <span>${escapeHtml(displayName)}</span>
          <span class="nav-cta-btn__chip">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </span>
        </button>
        <div class="nav-dropdown__menu" id="account-menu" role="menu">
          <a href="/src/pages/profile/profile.html" class="nav-dropdown__item" role="menuitem">My Profile</a>
          <a href="/src/pages/favorites/favorites.html" class="nav-dropdown__item" role="menuitem">My Favorites</a>
          <a href="/src/pages/bird-journal/bird-journal.html" class="nav-dropdown__item" role="menuitem">My Bird Journal</a>
          ${
            isVerifiedAdmin
              ? `<div class="nav-dropdown__divider"></div>
          <a href="/src/admin/dashboard/dashboard.html" class="nav-dropdown__item" role="menuitem">Admin Dashboard</a>`
              : ''
          }
          <div class="nav-dropdown__divider"></div>
          <button type="button" class="nav-dropdown__item" data-signout-btn role="menuitem">Sign Out</button>
        </div>
      </div>
    `
    : `
      <a href="/src/pages/login/login.html" class="site-nav__link">Login</a>
      <a href="/src/pages/register/register.html" class="nav-cta-btn">
        <span>Register</span>
        <span class="nav-cta-btn__chip">${ARROW_UP_RIGHT_SVG}</span>
      </a>
    `;

  const mobileAccountHtml = isAuthed
    ? `
      <div class="mobile-drawer__group">
        <a href="/src/pages/profile/profile.html" class="mobile-drawer__link">My Profile</a>
        <a href="/src/pages/favorites/favorites.html" class="mobile-drawer__link">My Favorites</a>
        <a href="/src/pages/ai-chat/ai-chat.html" class="mobile-drawer__link">AI Chat</a>
        <a href="/src/pages/bird-journal/bird-journal.html" class="mobile-drawer__link">My Bird Journal</a>
        ${
          isVerifiedAdmin
            ? `<div class="nav-dropdown__divider"></div>
        <a href="/src/admin/dashboard/dashboard.html" class="mobile-drawer__link">Admin Dashboard</a>`
            : ''
        }
        <button type="button" class="btn btn-ghost" data-signout-btn style="margin-top:8px;">Sign Out</button>
      </div>
    `
    : `
      <div class="mobile-drawer__group">
        <a href="/src/pages/login/login.html" class="btn btn-ghost">Login</a>
        <a href="/src/pages/register/register.html" class="btn btn-primary" style="margin-top:8px;">Register</a>
      </div>
    `;

  host.className = 'site-header';
  host.innerHTML = `
    <div class="container site-header__inner">
      <div class="site-header__bar">
        <a href="/src/pages/home/home.html" class="site-brand">
          ${BRAND_MARK_HTML}
          <span>Bantay Ibon</span>
        </a>
        <span class="site-nav-divider" aria-hidden="true"></span>
        <nav class="site-nav" aria-label="Primary navigation">
          ${navLinksHtml}
          <div class="nav-dropdown">
            <button type="button" class="nav-dropdown__trigger" data-dropdown-toggle="resources-menu" aria-expanded="false" aria-haspopup="menu">
              <span>Resources</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div class="nav-dropdown__menu" id="resources-menu" role="menu">
              ${resourceItemsHtml}
            </div>
          </div>
        </nav>

        <span class="site-nav-divider" aria-hidden="true"></span>

        <div class="site-actions">
          <button type="button" class="theme-toggle" data-theme-toggle aria-label="Switch theme">
            <svg data-theme-icon viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"></svg>
            <span data-theme-label>${currentTheme === 'dark' ? 'Dark' : 'Light'}</span>
          </button>
          <div class="site-actions__desktop">
            ${desktopAuthHtml}
          </div>
          <button type="button" class="mobile-menu-btn" data-mobile-menu-toggle aria-expanded="false" aria-controls="mobile-nav-drawer" aria-label="Toggle navigation menu">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M4 17h16"/></svg>
          </button>
        </div>
      </div>
    </div>

    <div class="mobile-drawer" id="mobile-nav-drawer" aria-hidden="true">
      <div class="mobile-drawer__group">
        ${NAV_LINKS.map((l) => `<a href="${l.href}" class="mobile-drawer__link">${escapeHtml(l.label)}</a>`).join('')}
      </div>
      <div class="mobile-drawer__group">
        ${RESOURCE_LINKS.map((l) => `<a href="${l.href}" class="mobile-drawer__link">${escapeHtml(l.label)}</a>`).join('')}
      </div>
      ${mobileAccountHtml}
    </div>
  `;

  updateThemeButtons(currentTheme);

  const closeAllMenus = (restoreFocus = false) => {
    const expandedTrigger = host.querySelector('[data-dropdown-toggle][aria-expanded="true"]');
    host.querySelectorAll('.nav-dropdown__menu').forEach((m) => m.classList.remove('is-open'));
    host.querySelectorAll('[data-dropdown-toggle]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    if (restoreFocus && expandedTrigger instanceof HTMLElement) {
      expandedTrigger.focus();
    }
  };

  host.querySelectorAll('[data-dropdown-toggle]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetId = btn.getAttribute('data-dropdown-toggle');
      const menu = document.getElementById(targetId);
      const isOpen = menu?.classList.contains('is-open');
      closeAllMenus(false);
      if (menu && !isOpen) {
        menu.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });

  if (!window.__bantayDocClickBound) {
    window.__bantayDocClickBound = true;
    document.addEventListener('click', () => {
      document.querySelectorAll('.nav-dropdown__menu').forEach((m) => m.classList.remove('is-open'));
      document.querySelectorAll('[data-dropdown-toggle]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    });
  }

  const mobileBtn = host.querySelector('[data-mobile-menu-toggle]');
  const drawer = host.querySelector('#mobile-nav-drawer');
  if (mobileBtn && drawer) {
    mobileBtn.addEventListener('click', () => {
      const nextOpen = !drawer.classList.contains('is-open');
      drawer.classList.toggle('is-open', nextOpen);
      drawer.setAttribute('aria-hidden', nextOpen ? 'false' : 'true');
      mobileBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (host.querySelector('.nav-dropdown__menu.is-open')) {
      closeAllMenus(true);
    }
    if (drawer?.classList.contains('is-open') && mobileBtn) {
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
      mobileBtn.setAttribute('aria-expanded', 'false');
      mobileBtn.focus();
    }
  });

  host.querySelectorAll('[data-signout-btn]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      closeAllMenus(false);

      openModal({
        title: 'Sign Out of Bantay Ibon?',
        bodyHtml: `
          <p style="color:var(--text-body); line-height:1.6; text-align:center;">
            Are you sure you want to sign out of your account? You will need to sign back in to access your private Bird Journal and saved favorites.
          </p>
          <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:10px; margin-top:20px;">
            <button type="button" class="btn btn-secondary" id="signout-cancel-btn">Cancel</button>
            <button type="button" class="btn btn-danger" id="signout-confirm-btn">Sign Out</button>
          </div>
        `,
      });

      document.getElementById('signout-cancel-btn')?.addEventListener('click', () => {
        closeModal();
      });

      document.getElementById('signout-confirm-btn')?.addEventListener('click', async () => {
        closeModal();
        try {
          await logoutUser();
          window.sessionStorage.removeItem('bantay_ibon_active_conv');
          showToast('Signed out successfully.', 'success');
          window.location.href = '/src/pages/home/home.html';
        } catch (err) {
          showToast(err.message || 'Unable to sign out.', 'error');
        }
      });
    });
  });

  return context;
}
