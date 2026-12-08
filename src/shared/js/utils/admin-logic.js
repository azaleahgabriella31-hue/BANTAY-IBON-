/**
 * Pure domain helpers and analytics formatters for the Bantay Ibon Admin Dashboard.
 */
import { normalizeConservationStatus } from './pure-logic.js';

export const ALLOWED_ADMIN_SPECIES_STATUSES = [
  'Critically Endangered',
  'Endangered',
  'Vulnerable',
  'Near Threatened',
];

export function resolveAdminSpeciesFormStatus(rawStatus, fallback = 'Endangered') {
  const normalized = normalizeConservationStatus(rawStatus);
  if (ALLOWED_ADMIN_SPECIES_STATUSES.includes(normalized.label)) {
    return normalized.label;
  }
  return fallback;
}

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
    if (st !== 'all') {
      const normalizedLabel = normalizeConservationStatus(row.conservation_status).label.toLowerCase();
      if (normalizedLabel !== st) return false;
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
    if (q) {
      const hay = `${item.question_text || ''} ${item.species_name || ''} ${item.species_scientific_name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function formatSpeciesOptionLabel(species) {
  if (!species || typeof species !== 'object') {
    return {
      id: '',
      commonName: '',
      scientificName: '',
      displayText: '',
      isPublished: true,
    };
  }
  const commonName = String(species.common_name || '').trim() || 'Unnamed Species';
  const scientificName = String(species.scientific_name || '').trim();
  const displayText = scientificName ? `${commonName} (${scientificName})` : commonName;
  return {
    id: String(species.id || ''),
    commonName,
    scientificName,
    displayText,
    isPublished: species.is_published !== false,
  };
}

export function filterSpeciesOptions(speciesList = [], query = '') {
  const list = Array.isArray(speciesList) ? speciesList.filter((sp) => sp && sp.id) : [];
  const sorted = [...list].sort((a, b) =>
    String(a.common_name || '').localeCompare(String(b.common_name || ''), undefined, { sensitivity: 'base' })
  );
  const q = String(query || '').trim().toLowerCase();
  if (!q) return sorted;

  return sorted.filter((sp) => {
    const common = String(sp.common_name || '').toLowerCase();
    const sci = String(sp.scientific_name || '').toLowerCase();
    const status = String(sp.conservation_status || '').toLowerCase();
    return common.includes(q) || sci.includes(q) || status.includes(q);
  });
}

export function findSpeciesById(speciesList = [], speciesId = null) {
  if (!speciesId) return null;
  const target = String(speciesId).trim();
  if (!target) return null;
  const list = Array.isArray(speciesList) ? speciesList : [];
  return list.find((sp) => sp && String(sp.id) === target) || null;
}

export function buildQuizQuestionSavePayload({
  questionText = '',
  questionType = 'multiple_choice',
  difficulty = 'easy',
  speciesId = null,
  isActive = true,
  explanation = '',
} = {}) {
  const cleanSpeciesId = typeof speciesId === 'string' ? speciesId.trim() : '';
  const cleanExplanation = typeof explanation === 'string' ? explanation.trim() : '';
  return {
    question_text: String(questionText || '').trim(),
    question_type: questionType === 'true_false' ? 'true_false' : 'multiple_choice',
    difficulty: ['easy', 'medium', 'hard'].includes(String(difficulty || '').toLowerCase())
      ? String(difficulty).toLowerCase()
      : 'easy',
    species_id: cleanSpeciesId || null,
    is_active: Boolean(isActive),
    explanation: cleanExplanation || null,
  };
}

export function pickRandomOptionIndex(optionCount, { previousIndex = null, rng = Math.random } = {}) {
  const count = Number.isInteger(optionCount) ? optionCount : 0;
  if (count <= 0) return -1;
  if (count === 1) return 0;

  const hasPrev = Number.isInteger(previousIndex) && previousIndex >= 0 && previousIndex < count;
  const candidates = [];
  for (let i = 0; i < count; i += 1) {
    if (!hasPrev || i !== previousIndex) {
      candidates.push(i);
    }
  }

  const raw = typeof rng === 'function' ? rng() : Math.random();
  const safe = Number.isFinite(raw) ? Math.min(0.999999999, Math.max(0, raw)) : 0;
  return candidates[Math.floor(safe * candidates.length)];
}

export function applySpeciesToQuizOptions(options = [], speciesName = '', targetIndex = 0, { confirmed = false } = {}) {
  const list = Array.isArray(options) ? options : [];
  const cleanName = String(speciesName || '').trim();
  if (!cleanName || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= list.length) {
    return {
      status: 'noop',
      options: list,
      targetIndex,
      existingText: '',
      speciesName: cleanName,
    };
  }

  const existingText = String(list[targetIndex]?.text || '').trim();
  if (existingText.length > 0 && !confirmed) {
    return {
      status: 'needs_confirmation',
      options: list,
      targetIndex,
      existingText,
      speciesName: cleanName,
    };
  }

  const nextOptions = list.map((opt, idx) => ({
    ...opt,
    text: idx === targetIndex ? cleanName : opt.text,
    isCorrect: idx === targetIndex,
  }));

  return {
    status: 'applied',
    options: nextOptions,
    targetIndex,
    existingText,
    speciesName: cleanName,
  };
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

/**
 * Builds continuous stadium-capsule buckets for the Registration Trend card.
 * Strict constraint: NEVER include dates or buckets in the future relative to `now`.
 * Only past and present time periods up to `now` are generated or populated.
 *
 * @param {Array<Object>} users - List of user records with created_at/registered_at
 * @param {'daily'|'weekly'|'monthly'|'yearly'} period - Grouping period
 * @param {Date} [now=new Date()] - Reference timestamp (never exceed this date/time)
 * @returns {Array<{ key: string, label: string, count: number }>}
 */
export function buildTrendBuckets(users = [], period = 'monthly', now = new Date()) {
  const refDate = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const nowTime = refDate.getTime();

  // Filter out any user registrations with future timestamps
  const validUsers = (Array.isArray(users) ? users : [])
    .map((u) => {
      const raw = u?.created_at || u?.registered_at || 0;
      const d = new Date(raw);
      return { ...u, _ts: Number.isNaN(d.getTime()) ? null : d };
    })
    .filter((u) => u._ts !== null && u._ts.getTime() <= nowTime);

  const currentYear = refDate.getFullYear();
  const currentMonth = refDate.getMonth(); // 0-indexed (0 = Jan)
  const currentDate = refDate.getDate();
  const startOfToday = new Date(currentYear, currentMonth, currentDate);

  if (period === 'monthly') {
    // Default to 3 months (current - 2, current - 1, current)
    let startOffset = 2;
    for (const u of validUsers) {
      const diffMonths = (currentYear - u._ts.getFullYear()) * 12 + (currentMonth - u._ts.getMonth());
      if (diffMonths > startOffset && diffMonths <= 11) {
        startOffset = diffMonths;
      }
    }

    const buckets = [];
    for (let i = startOffset; i >= 0; i--) {
      const d = new Date(currentYear, currentMonth - i, 1);
      // Hard clamp: Never allow any future month beyond currentMonth of currentYear
      if (d.getFullYear() > currentYear || (d.getFullYear() === currentYear && d.getMonth() > currentMonth)) {
        continue;
      }
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      buckets.push({ key, label, count: 0 });
    }

    for (const u of validUsers) {
      const key = `${u._ts.getFullYear()}-${String(u._ts.getMonth() + 1).padStart(2, '0')}`;
      const b = buckets.find((item) => item.key === key);
      if (b) b.count += 1;
    }
    return buckets;
  }

  if (period === 'daily') {
    const buckets = [];
    // 7 days ending strictly on today (no tomorrow or future days)
    for (let i = 6; i >= 0; i--) {
      const d = new Date(startOfToday.getTime() - i * 86400000);
      if (d.getTime() > startOfToday.getTime()) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      buckets.push({
        key,
        label,
        count: 0,
        start: d.getTime(),
        end: d.getTime() + 86400000 - 1,
      });
    }

    for (const u of validUsers) {
      const t = u._ts.getTime();
      const b = buckets.find((item) => t >= item.start && t <= item.end);
      if (b) b.count += 1;
    }
    return buckets.map(({ key, label, count }) => ({ key, label, count }));
  }

  if (period === 'weekly') {
    const buckets = [];
    // 4 rolling weeks ending strictly today (no future days)
    for (let i = 3; i >= 0; i--) {
      const d = new Date(startOfToday.getTime() - i * 7 * 86400000);
      if (d.getTime() > startOfToday.getTime()) continue;
      const key = `w-${i}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      buckets.push({
        key,
        label,
        count: 0,
        start: d.getTime() - 7 * 86400000,
        end: Math.min(nowTime, d.getTime() + 86400000 - 1),
      });
    }

    for (const u of validUsers) {
      const t = u._ts.getTime();
      const b = buckets.find((item) => t >= item.start && t <= item.end);
      if (b) b.count += 1;
    }
    return buckets.map(({ key, label, count }) => ({ key, label, count }));
  }

  if (period === 'yearly') {
    const buckets = [
      { key: String(currentYear - 2), label: String(currentYear - 2), count: 0, year: currentYear - 2 },
      { key: String(currentYear - 1), label: String(currentYear - 1), count: 0, year: currentYear - 1 },
      { key: String(currentYear), label: String(currentYear), count: 0, year: currentYear },
    ].filter((b) => b.year <= currentYear); // Strict clamp: never allow future years

    for (const u of validUsers) {
      const key = String(u._ts.getFullYear());
      const b = buckets.find((item) => item.key === key);
      if (b) b.count += 1;
    }
    return buckets.map(({ key, label, count }) => ({ key, label, count }));
  }

  return [];
}

export function isAdminAccount(profile, adminUserIds = []) {
  if (!profile || typeof profile !== 'object') return false;
  const role = String(profile.role || 'user').trim().toLowerCase();
  if (role === 'admin') return true;
  const adminSet = adminUserIds instanceof Set
    ? adminUserIds
    : new Set(
        (Array.isArray(adminUserIds) ? adminUserIds : [])
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      );
  const id = profile.id ? String(profile.id).trim() : '';
  return Boolean(id && adminSet.has(id));
}

export function filterRegularUsers(profiles = [], adminUserIds = []) {
  const list = Array.isArray(profiles) ? profiles : [];
  const adminSet = adminUserIds instanceof Set
    ? adminUserIds
    : new Set(
        (Array.isArray(adminUserIds) ? adminUserIds : [])
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      );
  return list.filter((profile) => profile && !isAdminAccount(profile, adminSet));
}

export function countRegularRegisteredUsers(profiles = [], adminUserIds = []) {
  return filterRegularUsers(profiles, adminUserIds).length;
}


