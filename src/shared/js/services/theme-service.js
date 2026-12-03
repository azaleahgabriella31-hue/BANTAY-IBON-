const STORAGE_KEY = 'bantay_ibon_theme';

export function normalizeTheme(value) {
  if (value === 'dark' || value === 'dusk') return 'dark';
  return 'light';
}

export function getSavedTheme() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return normalizeTheme(saved);
  } catch {
    return 'light';
  }
}

export function applyTheme(theme) {
  const normalized = normalizeTheme(theme);
  const legacyLight = normalized === 'dark' ? 'dusk' : 'day';
  document.documentElement.setAttribute('data-theme', normalized);
  document.documentElement.setAttribute('data-light', legacyLight);
  try {
    window.localStorage.setItem(STORAGE_KEY, normalized);
  } catch {
    // ignore storage restriction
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
  return applyTheme(next);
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

export function initTheme() {
  const theme = getSavedTheme();
  applyTheme(theme);
  if (!window.__bantayThemeClickBound) {
    window.__bantayThemeClickBound = true;
    document.addEventListener('click', (event) => {
      const target = event.target.closest('[data-theme-toggle]');
      if (target) {
        toggleTheme();
      }
    });
  }
  return theme;
}
