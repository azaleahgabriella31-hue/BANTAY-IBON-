import { resolveThemeState } from '../utils/pure-logic.js';

const STORAGE_KEY = 'bantay_ibon_theme';
const THEME_TRANSITION_MS = 320;

export function normalizeTheme(value) {
  return resolveThemeState(value).theme;
}

export function getSavedTheme() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return normalizeTheme(saved);
  } catch {
    return 'light';
  }
}

function clearThemeTransitionTimer() {
  if (window.__bantayThemeTransitionTimer) {
    window.clearTimeout(window.__bantayThemeTransitionTimer);
    window.__bantayThemeTransitionTimer = null;
  }
}

export function applyTheme(theme, options = {}) {
  const { animate = false, persist = true } = options;
  const { theme: normalized, legacyLight, colorScheme } = resolveThemeState(theme);
  const root = document.documentElement;

  if (animate) {
    clearThemeTransitionTimer();
    root.classList.remove('theme-preload');
    root.classList.add('theme-transitioning');
    window.__bantayThemeTransitionTimer = window.setTimeout(() => {
      root.classList.remove('theme-transitioning');
      window.__bantayThemeTransitionTimer = null;
    }, THEME_TRANSITION_MS);
  }

  root.setAttribute('data-theme', normalized);
  root.setAttribute('data-light', legacyLight);
  root.style.colorScheme = colorScheme;

  if (persist) {
    try {
      window.localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // ignore storage restriction
    }
  }

  updateThemeButtons(normalized);
  return normalized;
}

export function toggleTheme() {
  const current = normalizeTheme(
    document.documentElement.getAttribute('data-theme') ||
      document.documentElement.getAttribute('data-light') ||
      getSavedTheme()
  );
  const next = current === 'dark' ? 'light' : 'dark';
  return applyTheme(next, { animate: true, persist: true });
}

export function updateThemeButtons(activeTheme) {
  const normalized = normalizeTheme(activeTheme);
  const isDark = normalized === 'dark';
  const buttons = document.querySelectorAll('[data-theme-toggle]');
  buttons.forEach((btn) => {
    const nextLabel = isDark ? 'Light mode' : 'Dark mode';
    btn.setAttribute('aria-label', `Switch to ${nextLabel}`);
    btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    const textEl = btn.querySelector('[data-theme-label]');
    if (textEl) {
      textEl.textContent = isDark ? 'Dark' : 'Light';
    }
    const iconEl = btn.querySelector('[data-theme-icon]');
    if (iconEl) {
      iconEl.innerHTML = isDark
        ? '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'
        : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>';
    }
  });
}

function releasePreloadLock() {
  const root = document.documentElement;
  if (!root.classList.contains('theme-preload')) return;

  const done = () => root.classList.remove('theme-preload');
  if (typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(done);
    });
  } else {
    window.setTimeout(done, 32);
  }
}

export function initTheme() {
  const theme = getSavedTheme();
  applyTheme(theme, { animate: false, persist: false });
  releasePreloadLock();

  if (!window.__bantayThemeListenersBound) {
    window.__bantayThemeListenersBound = true;

    document.addEventListener('click', (event) => {
      const target = event.target.closest('[data-theme-toggle]');
      if (target) {
        toggleTheme();
      }
    });

    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        applyTheme(getSavedTheme(), { animate: false, persist: false });
        releasePreloadLock();
      } else {
        updateThemeButtons(getSavedTheme());
      }
    });

    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY) {
        applyTheme(event.newValue, { animate: true, persist: false });
      }
    });
  }

  return theme;
}
