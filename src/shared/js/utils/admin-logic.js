/**
 * Pure domain helpers and analytics formatters for the Bantay Ibon Admin Dashboard.
 */

export function getUserInitials(nameOrEmail) {
  const raw = String(nameOrEmail || '').trim();
  if (!raw) return 'AD';
  const base = raw.includes('@') ? raw.split('@')[0] : raw;
  const parts = base
    .replace(/[^a-zA-Z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function computeAdminArchiveSummary(stats = {}) {
  const toCount = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0);
  const publishedSpecies = toCount(stats.publishedSpecies);
  const totalSpecies = toCount(stats.totalSpecies);
  const draftSpecies = Math.max(0, totalSpecies - publishedSpecies);

  const conservation = toCount(stats.totalConservation);
  const contacts = toCount(stats.totalContacts);
  const laws = toCount(stats.totalLaws);
  const help = toCount(stats.totalHelp);

  const totalLibraryItems = conservation + contacts + laws + help;
  const publishedRatio = totalSpecies > 0 ? Math.round((publishedSpecies / totalSpecies) * 100) : 0;

  return {
    publishedSpecies,
    totalSpecies,
    draftSpecies,
    publishedRatio,
    totalLibraryItems,
  };
}

export function filterAdminSpecies(rows = [], { searchTerm = '', statusFilter = 'all', publishFilter = 'all' } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const q = String(searchTerm || '').trim().toLowerCase();
  const st = String(statusFilter || 'all').toLowerCase();
  const pub = String(publishFilter || 'all').toLowerCase();

  return list.filter((row) => {
    if (st !== 'all' && String(row.conservation_status || '').toLowerCase() !== st) {
      return false;
    }
    if (pub === 'published' && !row.is_published) return false;
    if (pub === 'draft' && row.is_published) return false;
    if (q) {
      const hay = `${row.common_name || ''} ${row.scientific_name || ''} ${row.habitat || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterAdminQuizQuestions(questions = [], { searchTerm = '', diffFilter = 'all', activeFilter = 'all' } = {}) {
  const list = Array.isArray(questions) ? questions : [];
  const q = String(searchTerm || '').trim().toLowerCase();
  const diff = String(diffFilter || 'all').toLowerCase();
  const act = String(activeFilter || 'all').toLowerCase();

  return list.filter((item) => {
    if (diff !== 'all' && String(item.difficulty || '').toLowerCase() !== diff) return false;
    if (act === 'active' && !item.is_active) return false;
    if (act === 'inactive' && item.is_active) return false;
    if (q && !String(item.question_text || '').toLowerCase().includes(q)) return false;
    return true;
  });
}

export function formatAdminRelativeDate(isoString) {
  if (!isoString) return 'Unavailable';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'Unavailable';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatAdminDateTime(isoString) {
  if (!isoString) return 'Unavailable';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'Unavailable';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function normalizeAdminTheme(value) {
  if (value === 'light' || value === 'day') return 'light';
  return 'dark';
}

export function getNextAdminTheme(currentTheme) {
  return normalizeAdminTheme(currentTheme) === 'dark' ? 'light' : 'dark';
}

export function getAdminThemeToggleMeta(activeTheme) {
  const theme = normalizeAdminTheme(activeTheme);
  const isDark = theme === 'dark';
  return {
    theme,
    isDark,
    shortLabel: isDark ? 'Dark' : 'Light',
    fullLabel: isDark ? 'Dark Mode' : 'Light Mode',
    ariaLabel: isDark ? 'Switch to Light mode' : 'Switch to Dark mode',
    ariaPressed: isDark ? 'true' : 'false',
  };
}

