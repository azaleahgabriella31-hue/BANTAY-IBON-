/**
 * Pure, framework-free domain logic for Bantay Ibon.
 * Decoupled from DOM and Supabase network calls for fast unit testing.
 */

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const ALLOWED_DOC_MIMES = new Set(['application/pdf', 'text/plain']);
export const ALLOWED_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp']);
export const ALLOWED_DOC_EXTS = new Set(['pdf', 'txt']);

export function normalizeSupabaseUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9-]+$/i.test(trimmed)) {
    return `https://${trimmed}.supabase.co`;
  }
  return trimmed;
}

export function normalizeConservationStatus(status) {
  const raw = String(status || '').trim();
  const lower = raw.toLowerCase();

  if (lower.includes('critically') || lower === 'cr') {
    return {
      code: 'CR',
      label: 'Critically Endangered',
      tone: 'cr',
      rank: 1,
      description: 'Facing an extremely high risk of extinction in the wild.',
    };
  }
  if (lower === 'endangered' || lower === 'en') {
    return {
      code: 'EN',
      label: 'Endangered',
      tone: 'en',
      rank: 2,
      description: 'Facing a very high risk of extinction in the wild.',
    };
  }
  if (lower.includes('vulnerable') || lower === 'vu') {
    return {
      code: 'VU',
      label: 'Vulnerable',
      tone: 'vu',
      rank: 3,
      description: 'Facing a high risk of extinction in the wild.',
    };
  }
  if (lower.includes('near threatened') || lower === 'nt') {
    return {
      code: 'NT',
      label: 'Near Threatened',
      tone: 'nt',
      rank: 4,
      description: 'Close to qualifying for a threatened category in the near future.',
    };
  }
  if (lower.includes('least concern') || lower === 'lc') {
    return {
      code: 'LC',
      label: 'Least Concern',
      tone: 'lc',
      rank: 5,
      description: 'Evaluated as having a comparatively lower immediate extinction risk.',
    };
  }
  return {
    code: raw ? raw.slice(0, 3).toUpperCase() : 'NE',
    label: raw || 'Status Unavailable',
    tone: 'neutral',
    rank: 99,
    description: 'Conservation classification as recorded in the Bantay Ibon archive.',
  };
}

export function selectBirdOfTheDay(speciesList, date = new Date()) {
  if (!Array.isArray(speciesList) || speciesList.length === 0) return null;
  const published = speciesList.filter((item) => item && item.is_published !== false);
  if (published.length === 0) return null;

  const sorted = [...published].sort((a, b) =>
    String(a.id || a.common_name || '').localeCompare(String(b.id || b.common_name || ''))
  );

  // Deterministic calendar day key in Asia/Manila (+08:00)
  const manilaMs = date.getTime() + 8 * 60 * 60 * 1000;
  const todayDate = new Date(manilaMs);
  const dayKey = todayDate.toISOString().slice(0, 10);

  const getIndexForDayKey = (key) => {
    let hash = 2166136261;
    for (let i = 0; i < key.length; i += 1) {
      hash ^= key.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return Math.abs(hash) % sorted.length;
  };

  let index = getIndexForDayKey(dayKey);

  if (sorted.length >= 2) {
    const yesterdayDate = new Date(todayDate.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayKey = yesterdayDate.toISOString().slice(0, 10);
    const yesterdayIndex = getIndexForDayKey(yesterdayKey);
    if (index === yesterdayIndex) {
      index = (index + 1) % sorted.length;
    }
  }

  return sorted[index];
}

export function filterAndSortSpecies(speciesList, options = {}) {
  const { query = '', status = 'all', sort = 'name-asc' } = options;
  const q = String(query || '').trim().toLowerCase();
  const statusFilter = String(status || 'all').trim().toLowerCase();

  let results = Array.isArray(speciesList) ? [...speciesList] : [];

  if (q) {
    results = results.filter((sp) => {
      const common = String(sp.common_name || '').toLowerCase();
      const sci = String(sp.scientific_name || '').toLowerCase();
      const desc = String(sp.description || '').toLowerCase();
      const hab = String(sp.habitat || '').toLowerCase();
      return common.includes(q) || sci.includes(q) || desc.includes(q) || hab.includes(q);
    });
  }

  if (statusFilter && statusFilter !== 'all') {
    results = results.filter((sp) => {
      const norm = normalizeConservationStatus(sp.conservation_status);
      return (
        norm.label.toLowerCase() === statusFilter ||
        norm.code.toLowerCase() === statusFilter
      );
    });
  }

  results.sort((a, b) => {
    if (sort === 'name-desc') {
      return String(b.common_name || '').localeCompare(String(a.common_name || ''));
    }
    if (sort === 'status') {
      const rankA = normalizeConservationStatus(a.conservation_status).rank;
      const rankB = normalizeConservationStatus(b.conservation_status).rank;
      if (rankA !== rankB) return rankA - rankB;
      return String(a.common_name || '').localeCompare(String(b.common_name || ''));
    }
    if (sort === 'recent') {
      const tA = new Date(a.created_at || 0).getTime();
      const tB = new Date(b.created_at || 0).getTime();
      return tB - tA;
    }
    return String(a.common_name || '').localeCompare(String(b.common_name || ''));
  });

  return results;
}

export function paginateItems(items, page = 1, pageSize = 12) {
  const safeItems = Array.isArray(items) ? items : [];
  const size = Math.max(1, Number(pageSize) || 12);
  const totalItems = safeItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / size));
  const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const start = (safePage - 1) * size;
  return {
    items: safeItems.slice(start, start + size),
    page: safePage,
    pageSize: size,
    totalItems,
    totalPages,
    hasNext: safePage < totalPages,
    hasPrev: safePage > 1,
  };
}

export function validateUploadFile(file, options = {}) {
  const { allowDocuments = true, maxBytes = MAX_UPLOAD_BYTES } = options;
  if (!file || typeof file !== 'object') {
    return { valid: false, error: 'No file selected.' };
  }
  const name = String(file.name || '');
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const mime = String(file.type || '').toLowerCase();
  const size = Number(file.size || 0);

  if (size <= 0) {
    return { valid: false, error: 'The selected file is empty.' };
  }
  if (size > maxBytes) {
    const mb = (maxBytes / (1024 * 1024)).toFixed(0);
    return { valid: false, error: `File exceeds the ${mb} MB upload limit.` };
  }

  const isImage = ALLOWED_IMAGE_EXTS.has(ext) && (!mime || ALLOWED_IMAGE_MIMES.has(mime));
  const isDoc =
    allowDocuments &&
    ALLOWED_DOC_EXTS.has(ext) &&
    (!mime || ALLOWED_DOC_MIMES.has(mime));

  if (!isImage && !isDoc) {
    return {
      valid: false,
      error: allowDocuments
        ? 'Unsupported file type. Allowed formats: JPG, JPEG, PNG, WEBP, PDF, or TXT.'
        : 'Unsupported image type. Allowed formats: JPG, JPEG, PNG, or WEBP.',
    };
  }

  return {
    valid: true,
    kind: isImage ? 'image' : 'document',
    extension: ext,
    mimeType:
      mime ||
      (ext === 'jpg' || ext === 'jpeg'
        ? 'image/jpeg'
        : ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : ext === 'pdf'
              ? 'application/pdf'
              : 'text/plain'),
  };
}

export function parseSseChunk(existingBuffer, chunkText) {
  const combined = (existingBuffer || '') + (chunkText || '');
  const normalized = combined.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const remainder = blocks.pop() ?? '';
  const events = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = 'message';
    const dataLines = [];
    for (const line of block.split('\n')) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) continue;
    const rawData = dataLines.join('\n');
    let data = rawData;
    try {
      data = JSON.parse(rawData);
    } catch {
      // keep raw string if non-JSON
    }
    events.push({ event: eventName, data });
  }

  return { events, remainder };
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return null;
  if (url.startsWith('/')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function validateExternalHttpUrl(rawUrl) {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) {
    return { valid: true, url: null, error: null };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        url: null,
        error: 'Reference URL must start with https:// or http://.',
      };
    }
    const host = String(parsed.hostname || '').trim().toLowerCase();
    if (!host || !host.includes('.') || host.startsWith('.') || host.endsWith('.')) {
      return {
        valid: false,
        url: null,
        error: 'Please enter a valid website address (for example, https://example.org/guide).',
      };
    }
    return { valid: true, url: parsed.toString(), error: null };
  } catch {
    return {
      valid: false,
      url: null,
      error: 'Please enter a valid URL starting with https:// or http://.',
    };
  }
}

export function renderSafeMarkdown(markdownText) {
  const escaped = escapeHtml(markdownText || '');
  const lines = escaped.split('\n');
  const htmlParts = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      htmlParts.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlParts.push('</ol>');
      inOl = false;
    }
  };

  const formatInline = (text) => {
    let out = text;
    // Links [label](url)
    out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, rawHref) => {
      const safe = sanitizeUrl(rawHref.replace(/&amp;/g, '&'));
      if (!safe) return label;
      const isInternal = safe.startsWith('/');
      const attrs = isInternal
        ? ''
        : ' target="_blank" rel="noopener noreferrer"';
      return `<a href="${escapeHtml(safe)}"${attrs}>${label}</a>`;
    });
    // Inline code
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Bold
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Italic (scientific names, emphasis)
    out = out.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
    return out;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      closeLists();
      const level = Math.min(headingMatch[1].length + 2, 5);
      htmlParts.push(`<h${level}>${formatInline(headingMatch[2])}</h${level}>`);
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul>');
        inUl = true;
      }
      htmlParts.push(`<li>${formatInline(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol>');
        inOl = true;
      }
      htmlParts.push(`<li>${formatInline(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    htmlParts.push(`<p>${formatInline(trimmed)}</p>`);
  }

  closeLists();
  return htmlParts.join('');
}

export function computeLearningStats(attempts, favoritesCount = 0) {
  const list = Array.isArray(attempts) ? attempts : [];
  const totalAttempts = list.length;
  if (totalAttempts === 0) {
    return {
      totalAttempts: 0,
      averageScore: 0,
      highestScore: 0,
      favoritesCount,
      byDifficulty: {
        easy: { attempts: 0, average: 0 },
        medium: { attempts: 0, average: 0 },
        hard: { attempts: 0, average: 0 },
      },
      recentAttempts: [],
    };
  }

  let sumPct = 0;
  let maxPct = 0;
  const buckets = {
    easy: { sum: 0, count: 0 },
    medium: { sum: 0, count: 0 },
    hard: { sum: 0, count: 0 },
  };

  const normalized = list.map((a) => {
    const totalQ = Number(a.total_questions || a.total || 0);
    const correct = Number(a.correct_answers ?? a.score ?? 0);
    const pct =
      typeof a.score_percentage === 'number'
        ? Math.round(a.score_percentage)
        : typeof a.percentage === 'number'
          ? Math.round(a.percentage)
          : totalQ > 0
            ? Math.round((correct / totalQ) * 100)
            : Number(a.score || 0);
    const diff = String(a.difficulty || 'easy').toLowerCase();
    sumPct += pct;
    if (pct > maxPct) maxPct = pct;
    if (buckets[diff]) {
      buckets[diff].sum += pct;
      buckets[diff].count += 1;
    }
    return { ...a, computedPercentage: pct };
  });

  return {
    totalAttempts,
    averageScore: Math.round(sumPct / totalAttempts),
    highestScore: maxPct,
    favoritesCount,
    byDifficulty: {
      easy: {
        attempts: buckets.easy.count,
        average: buckets.easy.count ? Math.round(buckets.easy.sum / buckets.easy.count) : 0,
      },
      medium: {
        attempts: buckets.medium.count,
        average: buckets.medium.count ? Math.round(buckets.medium.sum / buckets.medium.count) : 0,
      },
      hard: {
        attempts: buckets.hard.count,
        average: buckets.hard.count ? Math.round(buckets.hard.sum / buckets.hard.count) : 0,
      },
    },
    recentAttempts: normalized
      .sort((a, b) => new Date(b.created_at || b.completed_at || 0) - new Date(a.created_at || a.completed_at || 0))
      .slice(0, 10),
  };
}

export function computeRegistrationAnalytics(users, options = {}) {
  const {
    rangeFilter = 'all',
    startDate = '',
    endDate = '',
    period = 'daily',
    now = new Date(),
  } = options;

  const list = Array.isArray(users) ? users : [];
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const startOfYesterday = new Date(startOfToday.getTime() - 86400000);
  const startOf7Days = new Date(startOfToday.getTime() - 6 * 86400000);
  const startOf30Days = new Date(startOfToday.getTime() - 29 * 86400000);
  const startOfThisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const startOfPrevMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));

  const getTimestamp = (u) => {
    const t = new Date(u.created_at || u.registered_at || 0);
    return Number.isNaN(t.getTime()) ? null : t;
  };

  let todayCount = 0;
  let weekCount = 0;
  let monthCount = 0;
  let regularUsersCount = 0;

  for (const u of list) {
    if (String(u.role || 'user').toLowerCase() !== 'admin') {
      regularUsersCount += 1;
    }
    const ts = getTimestamp(u);
    if (!ts || ts > now) continue;
    if (ts >= startOfToday) todayCount += 1;
    if (ts >= startOf7Days) weekCount += 1;
    if (ts >= startOfThisMonth) monthCount += 1;
  }

  const filtered = list.filter((u) => {
    const ts = getTimestamp(u);
    if (ts && ts > now) return false;
    if (!ts) return rangeFilter === 'all';
    switch (rangeFilter) {
      case 'today':
        return ts >= startOfToday;
      case 'yesterday':
        return ts >= startOfYesterday && ts < startOfToday;
      case 'last7':
        return ts >= startOf7Days;
      case 'last30':
        return ts >= startOf30Days;
      case 'this_month':
        return ts >= startOfThisMonth;
      case 'prev_month':
        return ts >= startOfPrevMonth && ts < startOfThisMonth;
      case 'custom': {
        const s = startDate ? new Date(`${startDate}T00:00:00Z`) : null;
        const e = endDate ? new Date(`${endDate}T23:59:59.999Z`) : null;
        if (s && ts < s) return false;
        if (e && ts > e) return false;
        return true;
      }
      default:
        return true;
    }
  });

  const seriesMap = new Map();
  for (const u of filtered) {
    const ts = getTimestamp(u);
    if (!ts || ts > now) continue;
    let key;
    if (period === 'yearly') {
      key = String(ts.getUTCFullYear());
    } else if (period === 'monthly') {
      key = ts.toISOString().slice(0, 7);
    } else if (period === 'weekly') {
      const day = ts.getUTCDay();
      const diff = ts.getUTCDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(Date.UTC(ts.getUTCFullYear(), ts.getUTCMonth(), diff));
      key = monday.toISOString().slice(0, 10);
    } else {
      key = ts.toISOString().slice(0, 10);
    }
    seriesMap.set(key, (seriesMap.get(key) || 0) + 1);
  }

  const series = [...seriesMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, count]) => ({ label, count }));

  return {
    totalUsers: list.length,
    regularUsersCount,
    todayCount,
    weekCount,
    monthCount,
    filteredUsers: filtered,
    filteredCount: filtered.length,
    series,
  };
}

export function formatGeminiApiError(err) {
  const status = Number(err?.status || err?.statusCode || err?.error?.code || 0);
  const rawMessage = String(err?.message || err || '').trim();
  const lower = rawMessage.toLowerCase();

  if (status === 401 || status === 403 || lower.includes('permission_denied') || lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return {
      message: 'Birdie AI could not authenticate with the Gemini API. Please check the GEMINI_API_KEY configuration in Settings > Secrets.',
      retryable: false,
    };
  }
  if (status === 404 || lower.includes('not_found') || (lower.includes('model') && lower.includes('not found'))) {
    return {
      message: 'The configured Gemini model was not found or is currently unavailable.',
      retryable: false,
    };
  }
  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota') || lower.includes('rate limit')) {
    return {
      message: 'Birdie AI is temporarily rate-limited due to high demand. Please wait a moment and click Retry.',
      retryable: true,
    };
  }
  if (status === 400 || lower.includes('invalid_argument')) {
    return {
      message: 'Birdie AI received an invalid request configuration or unsupported attachment format.',
      retryable: false,
    };
  }
  if (status >= 500 || lower.includes('unavailable') || lower.includes('deadline') || lower.includes('timeout') || lower.includes('econnreset') || lower.includes('fetch failed')) {
    return {
      message: 'The AI service is temporarily busy or unreachable. Please click Retry in a moment.',
      retryable: true,
    };
  }
  return {
    message: 'Unable to generate an AI response right now. Please try again.',
    retryable: true,
  };
}

const QUERY_STOPWORDS = new Set([
  'the', 'and', 'for', 'what', 'which', 'how', 'this', 'that', 'with', 'about', 'from',
  'bird', 'birds', 'philippine', 'philippines', 'makes', 'unique', 'tell', 'briefly',
  'explain', 'where', 'when', 'does', 'have', 'help', 'can', 'why', 'look', 'like',
  'find', 'see', 'saw', 'more', 'some', 'are', 'they', 'them', 'their', 'live', 'lives',
  'please', 'could', 'would', 'should', 'into', 'than', 'very', 'just', 'know',
]);

export function resolveBirdImagePublicUrl(imagePath, supabaseUrl = '') {
  const raw = String(imagePath || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const base = normalizeSupabaseUrl(supabaseUrl);
  if (!base) return '';
  return `${base}/storage/v1/object/public/bird-images/${raw.replace(/^\/+/, '')}`;
}

export function matchSpeciesForQuery(speciesList, queryText = '', fallbackText = '', limit = 2) {
  const list = Array.isArray(speciesList) ? speciesList.filter((s) => s && s.id && s.common_name) : [];
  if (list.length === 0 || limit <= 0) return [];

  const scoreAgainstText = (text) => {
    const clean = String(text || '').toLowerCase().trim();
    if (!clean) return [];
    const tokens = clean
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !QUERY_STOPWORDS.has(w));

    const scored = [];
    for (const sp of list) {
      const common = String(sp.common_name || '').toLowerCase();
      const sci = String(sp.scientific_name || '').toLowerCase();
      const desc = String(sp.description || '').toLowerCase();
      const habitat = String(sp.habitat || '').toLowerCase();
      let score = 0;

      if (common && clean.includes(common)) score += 12;
      if (sci && clean.includes(sci)) score += 12;

      for (const tok of tokens) {
        if (common.includes(tok)) score += 5;
        else if (sci.includes(tok)) score += 4;
        else if (habitat.includes(tok) || desc.includes(tok)) score += 1;
      }

      if (score >= 4) {
        scored.push({ sp, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((item) => item.sp);
  };

  const direct = scoreAgainstText(queryText);
  if (direct.length > 0) return direct;
  return scoreAgainstText(fallbackText);
}

export function buildBirdieCompanionMeta({
  queryText = '',
  responseText = '',
  matchedSpecies = [],
  contextType = 'general',
  supabaseUrl = '',
} = {}) {
  const q = String(queryText || '').toLowerCase();
  const combined = `${q} ${String(responseText || '').toLowerCase()}`;
  const speciesArr = Array.isArray(matchedSpecies) ? matchedSpecies.slice(0, 2) : [];

  const speciesCards = speciesArr.map((sp) => ({
    id: sp.id,
    commonName: sp.common_name,
    scientificName: sp.scientific_name || '',
    conservationStatus: sp.conservation_status || '',
    habitat: sp.habitat || '',
    imageUrl: resolveBirdImagePublicUrl(sp.image_path, supabaseUrl),
    imageAlt: sp.image_alt || `${sp.common_name} photograph`,
    detailUrl: `/src/pages/species-detail/species-detail.html?id=${encodeURIComponent(sp.id)}`,
  }));

  const isEmergency = /\b(injur|hurt|rescue|traffick|poach|cage|illegal|captur|emergency|hotline|denr)\b/.test(combined);
  const isLaws = /\b(law|act|9147|ra\s*9147|legal|penalt|protect|permit|dao)\b/.test(combined);
  const isJournalOrId = contextType === 'journal'
    || contextType === 'bird_identification'
    || /\b(identif|spot|spotted|saw|sighting|photo|plumage|feathers|beak|call|journal)\b/.test(combined);
  const isQuiz = /\b(quiz|test|learn|study|score)\b/.test(combined);
  const isVague = q.replace(/[^a-z0-9\s]/g, '').trim().split(/\s+/).filter(Boolean).length <= 1
    && speciesArr.length === 0;

  let followUps = [];
  if (isVague) {
    followUps = [
      'Tell me about the Philippine Eagle',
      'How do I identify a bird I spotted?',
      'Which Philippine birds are endangered?',
    ];
  } else if (speciesArr.length > 0) {
    const primary = speciesArr[0];
    const name = primary.common_name;
    const candidates = [
      !q.includes('habitat') && !q.includes('live') && `Where does the ${name} live?`,
      !q.includes('threat') && !q.includes('endanger') && `What threats face the ${name}?`,
      !q.includes('identif') && !q.includes('look') && `How can I recognize the ${name} in the wild?`,
      `How can communities help protect the ${name}?`,
    ].filter(Boolean);
    followUps = candidates.slice(0, 3);
  } else if (isEmergency) {
    followUps = [
      'What should I avoid doing when I find an injured bird?',
      'Which laws protect injured or traded wildlife?',
      'How do I log a wildlife sighting safely?',
    ];
  } else if (isLaws) {
    followUps = [
      'Who do I contact to report illegal bird trade?',
      'Which Philippine birds are strictly protected?',
      'How can local communities support conservation?',
    ];
  } else if (isJournalOrId) {
    followUps = [
      'What bird features are most helpful to record?',
      'Which threatened species are easy to confuse?',
      'How do I save a sighting in My Bird Journal?',
    ];
  } else {
    followUps = [
      'Which Philippine birds are critically endangered?',
      'How do I identify a bird from its features?',
      'How can I help protect bird habitats?',
    ];
  }

  const actions = [];
  const pushAction = (label, href) => {
    if (!actions.some((a) => a.href === href)) {
      actions.push({ label, href });
    }
  };

  if (speciesCards[0]) {
    pushAction(`View ${speciesCards[0].commonName}`, speciesCards[0].detailUrl);
  }
  if (isEmergency) {
    pushAction('Emergency Contacts', '/src/pages/emergency-contacts/emergency-contacts.html');
  }
  if (isLaws) {
    pushAction('Wildlife Laws', '/src/pages/laws/laws.html');
  }
  if (isJournalOrId) {
    pushAction('My Bird Journal', '/src/pages/bird-journal/bird-journal.html');
  }
  if (isQuiz) {
    pushAction('Take a Quiz', '/src/pages/quizzes/quizzes.html');
  }

  pushAction('Explore Birds', '/src/pages/explore/explore.html');
  if (actions.length < 2) {
    pushAction('My Bird Journal', '/src/pages/bird-journal/bird-journal.html');
  }

  return {
    speciesCards,
    followUps: followUps.slice(0, 3),
    actions: actions.slice(0, 3),
  };
}

export function shouldShowStarterSuggestions({
  isConversationOpen = true,
  hasFocusedInput = false,
  hasPlacedQuestion = false,
  inputValue = '',
} = {}) {
  const hasTypedText = String(inputValue || '').trim().length > 0;
  return Boolean(isConversationOpen && hasFocusedInput && !hasPlacedQuestion && !hasTypedText);
}

const SPLASH_EXCLUDED_PAGE_KEYS = new Set([
  'login',
  'register',
  'forgot-password',
  'reset-password',
  'admin',
]);

export function shouldShowSplashGate({
  pageKey = 'home',
  hasSeenInSession = false,
  prefersReducedMotion = false,
  search = '',
  hash = '',
} = {}) {
  if (hasSeenInSession || prefersReducedMotion) return false;
  const normalizedKey = String(pageKey || '').trim().toLowerCase();
  if (SPLASH_EXCLUDED_PAGE_KEYS.has(normalizedKey) || normalizedKey.startsWith('admin')) {
    return false;
  }
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  if (params.get('skipSplash') === '1' || params.has('next') || params.has('code')) {
    return false;
  }
  if (String(hash || '').includes('access_token')) {
    return false;
  }
  return true;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t) {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function computeEagleSplashPose(rawProgress) {
  const t = clamp01(Number(rawProgress) || 0);

  // Flight trajectory across screen -> hover above I slot -> descend to baseline (t = 0.72)
  let xVw = 0;
  let yVh = 0;
  let scale = 1;
  let bodyTiltDeg = 0;

  if (t < 0.44) {
    // Phase 1: Graceful soaring sweep from upper-left across upper-right
    const p = easeInOutCubic(t / 0.44);
    xVw = -38 + p * 56; // -38vw -> +18vw
    yVh = -24 - Math.sin(p * Math.PI) * 7 + p * 5; // gentle buoyant arc
    scale = 1.65 - p * 0.15;
    bodyTiltDeg = 14 - p * 22; // banking gently from +14deg to -8deg
  } else if (t < 0.72) {
    // Phase 2: Banking back toward center and flaring downward onto the "I" slot
    const p = easeInOutCubic((t - 0.44) / 0.28);
    xVw = 18 * (1 - p);
    // Slight hover flare arc before touchdown
    yVh = -19 * Math.pow(1 - p, 1.35) - Math.sin(p * Math.PI) * 3;
    scale = 1.5 - p * 0.5;
    bodyTiltDeg = -8 * (1 - p) - Math.sin(p * Math.PI) * 10;
  } else {
    // Phase 3+: Touchdown and settled cleanly in the "I" slot
    xVw = 0;
    yVh = 0;
    scale = 1;
    bodyTiltDeg = 0;
  }

  // Wing flap & fold kinematics
  let wingFlap = 0;
  let wingFold = 0;
  let flare = 0;
  let tailSpread = 0.25;

  if (t < 0.44) {
    // 3 natural wingbeat cycles during soaring
    wingFlap = Math.sin(t * Math.PI * 13.5);
    tailSpread = 0.35;
  } else if (t < 0.58) {
    // Wide serene glide with subtle dihedral lift
    const p = (t - 0.44) / 0.14;
    wingFlap = 0.28 + Math.sin(p * Math.PI) * 0.12;
    tailSpread = 0.45 + p * 0.25;
  } else if (t < 0.73) {
    // Braking flare right before landing
    const p = (t - 0.58) / 0.15;
    flare = Math.sin(p * Math.PI);
    wingFlap = 0.35 - Math.sin(p * Math.PI) * 0.7;
    tailSpread = 0.7 + flare * 0.3;
  } else {
    // Fold wings smoothly inward alongside torso into upright "I" shape
    const p = easeOutCubic((t - 0.73) / 0.14);
    wingFold = p;
    wingFlap = 0;
    tailSpread = 0.7 * (1 - p) + 0.12 * p;
  }

  // Landing bounce & squash-and-stretch (Pixar touchdown beat)
  let squashX = 1;
  let squashY = 1;
  let wordmarkDipPx = 0;
  if (t >= 0.72 && t < 0.85) {
    const p = (t - 0.72) / 0.13;
    const damp = Math.sin(p * Math.PI * 2) * Math.exp(-p * 3.5);
    squashY = 1 - damp * 0.11;
    squashX = 1 + damp * 0.08;
    wordmarkDipPx = Math.max(0, Math.sin(p * Math.PI) * Math.exp(-p * 2.2) * 3.5);
  }

  // Crest perk, talons reach, Pixar head glance, spotlight & "I" glyph blend
  const talonsReach = t < 0.56 ? 0 : t < 0.73 ? easeOutCubic((t - 0.56) / 0.17) : 1;
  const crestPerk = t < 0.72 ? 0.2 : easeOutCubic((t - 0.72) / 0.14);

  let headTurnDeg = 0;
  if (t >= 0.82 && t < 0.96) {
    const p = (t - 0.82) / 0.14;
    headTurnDeg = Math.sin(p * Math.PI * 2) * -6;
  }

  const shadowOpacity = t < 0.55 ? 0 : t < 0.72 ? easeOutCubic((t - 0.55) / 0.17) * 0.52 : 0.52;
  const shadowScale = t < 0.55 ? 0.35 : t < 0.72 ? 0.35 + easeOutCubic((t - 0.55) / 0.17) * 0.65 : 1;
  const iGlow = t < 0.74 ? 0 : easeOutCubic((t - 0.74) / 0.14);

  return {
    xVw,
    yVh,
    scale,
    bodyTiltDeg,
    wingFlap,
    wingFold,
    flare,
    tailSpread,
    talonsReach,
    crestPerk,
    headTurnDeg,
    squashX,
    squashY,
    wordmarkDipPx,
    shadowOpacity,
    shadowScale,
    iGlow,
  };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value) {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function formatFileSizeLabel(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function resolveQuizAttemptAnswers({
  answers = [],
  questions = [],
  options = [],
  answerKeys = [],
  speciesList = [],
} = {}) {
  const questionsById = new Map();
  for (const q of questions || []) {
    if (q?.id) questionsById.set(String(q.id).toLowerCase(), q);
  }

  const optionsById = new Map();
  for (const opt of options || []) {
    if (opt?.id) optionsById.set(String(opt.id).toLowerCase(), opt);
  }

  const keysByQuestionId = new Map();
  for (const k of answerKeys || []) {
    if (k?.question_id && k?.correct_option_id) {
      keysByQuestionId.set(String(k.question_id).toLowerCase(), k.correct_option_id);
    }
  }

  const speciesById = new Map();
  for (const sp of speciesList || []) {
    if (sp?.id) speciesById.set(String(sp.id).toLowerCase(), sp);
  }

  const formatSpeciesName = (sp) => {
    if (!sp?.common_name) return null;
    return sp.scientific_name ? `${sp.common_name} (${sp.scientific_name})` : sp.common_name;
  };

  const resolveReadableText = (optionId, rawText = null) => {
    const idKey = optionId ? String(optionId).trim().toLowerCase() : '';
    const opt = idKey ? optionsById.get(idKey) : null;
    const candidate = String(opt?.option_text || rawText || '').trim();

    if (candidate) {
      if (isUuidString(candidate)) {
        const sp = speciesById.get(candidate.toLowerCase());
        return formatSpeciesName(sp) || null;
      }
      return candidate;
    }

    if (idKey) {
      const sp = speciesById.get(idKey);
      if (sp) return formatSpeciesName(sp);
    }

    return null;
  };

  return (answers || []).map((ans) => {
    const qIdKey = ans?.question_id ? String(ans.question_id).toLowerCase() : '';
    const joinedQ = ans?.quiz_questions || null;
    const matchedQ = (qIdKey ? questionsById.get(qIdKey) : null) || joinedQ;
    const qSpeciesId = matchedQ?.species_id ? String(matchedQ.species_id).toLowerCase() : '';
    const questionSpecies = qSpeciesId ? speciesById.get(qSpeciesId) : null;

    const joinedSelectedText = ans?.quiz_options?.option_text || ans?.selected_option_text || null;
    const selectedText = resolveReadableText(ans?.selected_option_id, joinedSelectedText);

    const correctOptionId =
      ans?.correct_option_id ||
      (qIdKey ? keysByQuestionId.get(qIdKey) : null) ||
      (ans?.is_correct ? ans?.selected_option_id : null);

    const correctText = resolveReadableText(correctOptionId, ans?.correct_option_text || null);

    const safeSelected =
      selectedText || (ans?.selected_option_id ? 'Recorded answer unavailable' : 'No answer recorded');

    return {
      ...ans,
      question_text: matchedQ?.question_text || ans?.question_text || 'Question text unavailable',
      difficulty: matchedQ?.difficulty || ans?.difficulty || null,
      explanation: matchedQ?.explanation || ans?.explanation || null,
      species_name: formatSpeciesName(questionSpecies) || ans?.species_name || null,
      selected_option_text: safeSelected,
      correct_option_id: correctOptionId || null,
      correct_option_text: correctText,
      is_correct: Boolean(ans?.is_correct),
    };
  });
}

export function computeTargetImageDimensions(width, height, maxDim = 1280) {
  const w = Math.max(1, Math.round(Number(width) || 0));
  const h = Math.max(1, Math.round(Number(height) || 0));
  const cap = Math.max(64, Math.round(Number(maxDim) || 1280));
  if (w <= cap && h <= cap) {
    return { width: w, height: h, resized: false };
  }
  const scale = cap / Math.max(w, h);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    resized: true,
  };
}

export function reconcileBirdIdentificationResult(aiResult = {}, publishedSpecies = [], supabaseUrl = '') {
  const speciesArr = Array.isArray(publishedSpecies) ? publishedSpecies.filter((s) => s && s.id) : [];
  const containsBird = aiResult?.containsBird !== false;

  const normalizeName = (val) => String(val || '').trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '');
  const rawId = String(aiResult?.matchedDatabaseSpeciesId || '').trim();
  const rawCommon = String(aiResult?.commonName || '').trim();
  const rawSci = String(aiResult?.scientificName || '').trim();

  const findDbSpecies = () => {
    if (!containsBird) return null;
    if (rawId) {
      const byId = speciesArr.find((s) => String(s.id).toLowerCase() === rawId.toLowerCase());
      if (byId) return byId;
    }
    const targetSci = normalizeName(rawSci);
    if (targetSci) {
      const bySci = speciesArr.find((s) => normalizeName(s.scientific_name) === targetSci);
      if (bySci) return bySci;
    }
    const targetCommon = normalizeName(rawCommon);
    if (targetCommon) {
      const byCommon = speciesArr.find((s) => normalizeName(s.common_name) === targetCommon);
      if (byCommon) return byCommon;
    }
    return null;
  };

  const dbMatch = findDbSpecies();
  const rawImageQuality = String(aiResult?.imageQuality || '').trim().toLowerCase();
  const imageQuality = ['clear', 'partially_obscured', 'blurry_or_distant', 'non_bird'].includes(rawImageQuality)
    ? rawImageQuality
    : containsBird
      ? 'clear'
      : 'non_bird';

  let confidencePercent = Number(aiResult?.confidencePercent);
  if (!Number.isFinite(confidencePercent)) confidencePercent = 0;
  confidencePercent = Math.max(0, Math.min(95, Math.round(confidencePercent)));
  if (!containsBird) confidencePercent = 0;
  if (containsBird && (imageQuality === 'blurry_or_distant' || imageQuality === 'partially_obscured') && confidencePercent > 75) {
    confidencePercent = 75;
  }

  const rawLevel = String(aiResult?.confidenceLevel || '').trim().toLowerCase();
  let confidenceLevel = ['high', 'moderate', 'low', 'uncertain'].includes(rawLevel)
    ? rawLevel
    : confidencePercent >= 80
      ? 'high'
      : confidencePercent >= 55
        ? 'moderate'
        : confidencePercent >= 30
          ? 'low'
          : 'uncertain';

  if (!containsBird) confidenceLevel = 'uncertain';

  const observedTraits = Array.isArray(aiResult?.observedTraits)
    ? aiResult.observedTraits.map((t) => String(t || '').trim()).filter(Boolean).slice(0, 8)
    : [];

  const similarSpecies = Array.isArray(aiResult?.similarSpecies)
    ? aiResult.similarSpecies
        .filter((s) => s && String(s.commonName || '').trim())
        .slice(0, 4)
        .map((s) => {
          const simSciNorm = normalizeName(s.scientificName);
          const simCommonNorm = normalizeName(s.commonName);
          const simDb = speciesArr.find(
            (sp) =>
              (simSciNorm && normalizeName(sp.scientific_name) === simSciNorm) ||
              (simCommonNorm && normalizeName(sp.common_name) === simCommonNorm)
          );
          return {
            commonName: simDb?.common_name || String(s.commonName || '').trim(),
            scientificName: simDb?.scientific_name || String(s.scientificName || '').trim(),
            distinction: String(s.distinction || '').trim(),
            speciesId: simDb?.id || null,
            detailUrl: simDb ? `/src/pages/species-detail/species-detail.html?id=${encodeURIComponent(simDb.id)}` : null,
          };
        })
    : [];

  const candidateMatches = Array.isArray(aiResult?.candidateMatches)
    ? aiResult.candidateMatches
        .filter((c) => c && String(c.commonName || '').trim())
        .slice(0, 3)
        .map((c) => {
          const candSciNorm = normalizeName(c.scientificName);
          const candCommonNorm = normalizeName(c.commonName);
          const candDb = speciesArr.find(
            (sp) =>
              (candSciNorm && normalizeName(sp.scientific_name) === candSciNorm) ||
              (candCommonNorm && normalizeName(sp.common_name) === candCommonNorm)
          );
          return {
            commonName: candDb?.common_name || String(c.commonName || '').trim(),
            scientificName: candDb?.scientific_name || String(c.scientificName || '').trim(),
            confidenceLevel: String(c.confidenceLevel || '').trim() || 'possible',
            whyPossible: String(c.whyPossible || '').trim(),
            keyDifference: String(c.keyDifference || '').trim(),
            speciesId: candDb?.id || null,
            detailUrl: candDb ? `/src/pages/species-detail/species-detail.html?id=${encodeURIComponent(candDb.id)}` : null,
          };
        })
    : [];

  if (!containsBird) {
    return {
      containsBird: false,
      imageQuality: 'non_bird',
      databaseVerification: 'not_applicable',
      commonName: null,
      scientificName: null,
      conservationStatus: null,
      confidencePercent: 0,
      confidenceLevel: 'uncertain',
      observedTraits,
      explanation: String(aiResult?.explanation || 'This image does not appear to show an identifiable bird. Please upload a clear photograph showing a bird in frame.').trim(),
      uncertaintyNote: String(aiResult?.uncertaintyNote || '').trim() || 'No identifiable bird detected in the uploaded image.',
      philippineContext: '',
      similarSpecies: [],
      candidateMatches: [],
      speciesId: null,
      detailUrl: null,
      imageUrl: null,
    };
  }

  const commonName = dbMatch?.common_name || rawCommon || 'Unidentified Bird Species';
  const scientificName = dbMatch?.scientific_name || rawSci || '';
  const conservationStatus = dbMatch?.conservation_status || String(aiResult?.conservationStatus || '').trim() || null;

  return {
    containsBird: true,
    imageQuality,
    databaseVerification: dbMatch ? 'verified_database_match' : 'ai_general_knowledge_only',
    commonName,
    scientificName,
    conservationStatus,
    confidencePercent,
    confidenceLevel,
    observedTraits,
    explanation: String(aiResult?.explanation || '').trim() || 'Identified from visible plumage, structure, and habitat cues.',
    uncertaintyNote: String(aiResult?.uncertaintyNote || '').trim(),
    philippineContext: String(aiResult?.philippineContext || '').trim(),
    similarSpecies,
    candidateMatches,
    speciesId: dbMatch?.id || null,
    detailUrl: dbMatch ? `/src/pages/species-detail/species-detail.html?id=${encodeURIComponent(dbMatch.id)}` : null,
    imageUrl: dbMatch ? resolveBirdImagePublicUrl(dbMatch.image_path, supabaseUrl) : null,
  };
}

export function formatBirdIdentificationMarkdown(result) {
  if (!result || !result.containsBird) {
    return result?.explanation || 'I could not detect an identifiable bird in this image. Try uploading a closer or clearer photo of a bird.';
  }

  const lines = [];
  const sciPart = result.scientificName ? ` (*${result.scientificName}*)` : '';
  if (result.detailUrl) {
    lines.push(`**Possible Match:** [${result.commonName}](${result.detailUrl})${sciPart}`);
  } else {
    lines.push(`**Possible Match:** **${result.commonName}**${sciPart}`);
  }

  const confText = result.confidencePercent > 0
    ? `${result.confidenceLevel} (~${result.confidencePercent}%)`
    : result.confidenceLevel;
  lines.push(`**Estimated Confidence:** ${confText} *(educational identification, not 100% certain)*`);

  if (result.databaseVerification === 'verified_database_match') {
    lines.push(`**Source:** Verified against the Bantay Ibon species database`);
  } else {
    lines.push(`**Source:** AI ornithological knowledge *(not found in the local Bantay Ibon species database)*`);
  }

  if (result.conservationStatus) {
    lines.push(`**Conservation Status:** ${result.conservationStatus}`);
  }
  if (result.observedTraits?.length) {
    lines.push(`**Observed Features:** ${result.observedTraits.join('; ')}`);
  }
  if (result.explanation) {
    lines.push('');
    lines.push(result.explanation);
  }
  if (result.uncertaintyNote) {
    lines.push('');
    lines.push(`*Uncertainty note:* ${result.uncertaintyNote}`);
  }
  if (result.similarSpecies?.length) {
    const simList = result.similarSpecies
      .map((s) => `${s.commonName}${s.scientificName ? ` (*${s.scientificName}*)` : ''}${s.distinction ? ` — ${s.distinction}` : ''}`)
      .join('; ');
    lines.push('');
    lines.push(`**Similar Species:** ${simList}`);
  }

  return lines.join('\n');
}

export function buildQuizSummaryData(attempt = {}, answers = []) {
  const safeAnswers = Array.isArray(answers) ? answers : [];
  const totalQuestions = Math.max(0, Number(attempt?.total_questions || safeAnswers.length || 0));
  const correctAnswers = Math.max(
    0,
    Math.min(
      totalQuestions || Number.MAX_SAFE_INTEGER,
      Number(attempt?.correct_answers ?? attempt?.score ?? 0)
    )
  );
  const incorrectAnswers = Math.max(0, totalQuestions - correctAnswers);
  const percentage =
    typeof attempt?.percentage === 'number' && Number.isFinite(attempt.percentage)
      ? Math.max(0, Math.min(100, Math.round(attempt.percentage)))
      : totalQuestions > 0
        ? Math.round((correctAnswers / totalQuestions) * 100)
        : 0;

  const rawDifficulty = String(attempt?.difficulty || '').trim().toLowerCase();
  const validDifficulty = ['easy', 'medium', 'hard'].includes(rawDifficulty) ? rawDifficulty : '';
  const formattedLevel = validDifficulty
    ? `${validDifficulty.charAt(0).toUpperCase()}${validDifficulty.slice(1)} Level`
    : 'Quiz Level';

  const retryHref = validDifficulty
    ? `/src/pages/quiz-session/quiz-session.html?difficulty=${encodeURIComponent(validDifficulty)}`
    : '/src/pages/quizzes/quizzes.html';

  let feedback;
  if (percentage >= 85) {
    if (validDifficulty === 'easy') {
      feedback = 'Outstanding conservation knowledge. You are ready to advance to Medium Level species identification.';
    } else if (validDifficulty === 'medium') {
      feedback = 'Outstanding conservation knowledge. You are ready to advance to Hard Level species identification.';
    } else {
      feedback = 'Outstanding conservation knowledge across Philippine avian biodiversity and wildlife stewardship.';
    }
  } else if (percentage >= 60) {
    feedback = 'Solid progress! Review the questions below to strengthen your field identification and conservation knowledge.';
  } else {
    feedback = 'Keep exploring the Bantay Ibon species guide and conservation library, then try again.';
  }

  const rawDate = attempt?.created_at || attempt?.completed_at || '';
  const parsedDate = rawDate ? new Date(rawDate) : null;
  let completedDateLabel = 'Unavailable';
  if (parsedDate && !Number.isNaN(parsedDate.getTime())) {
    const mm = String(parsedDate.getMonth() + 1).padStart(2, '0');
    const dd = String(parsedDate.getDate()).padStart(2, '0');
    const yyyy = parsedDate.getFullYear();
    completedDateLabel = `${mm}/${dd}/${yyyy}`;
  }

  const rankTitle =
    percentage >= 90
      ? 'Master Ornithologist'
      : percentage >= 75
        ? 'Senior Ornithologist'
        : percentage >= 60
          ? 'Field Observer'
          : 'Conservation Novice';

  return {
    totalQuestions,
    correctAnswers,
    incorrectAnswers,
    percentage,
    difficulty: validDifficulty,
    formattedLevel,
    feedback,
    completedDateLabel,
    retryHref,
    rankTitle,
    rankProgress: percentage,
  };
}

const TITLE_PREFIX_REGEX = /^(?:(?:concise|short|conversation|topic|chat|generated|suggested)\s+)?title\s*:\s*/i;
const BARE_TITLE_LABEL_REGEX = /^(?:(?:concise|short|conversation|topic|chat|generated|suggested)\s+)?title\s*:?\s*$/i;

export function sanitizeConversationTitle(rawTitle, fallbackTitle = 'Bird Conversation') {
  const raw = String(rawTitle || '').trim();
  if (!raw) return fallbackTitle;

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^["'`#*\s]+|["'`#*\s]+$/g, '').trim())
    .filter(Boolean);

  for (const line of lines) {
    let cleaned = line.replace(TITLE_PREFIX_REGEX, '').trim();
    cleaned = cleaned.replace(/^["'`#*\s:-]+|["'`#*\s]+$/g, '').replace(/[.]+$/, '').trim();
    if (!cleaned || BARE_TITLE_LABEL_REGEX.test(cleaned)) {
      continue;
    }
    if (cleaned.length >= 3) {
      return cleaned.replace(/\s+/g, ' ').slice(0, 60);
    }
  }

  return fallbackTitle;
}

export function deriveConversationTopicTitle(messages, fallbackTitle = 'Bird Conversation') {
  let text = '';
  if (Array.isArray(messages)) {
    text = messages
      .map((m) => (typeof m === 'string' ? m : m?.content || ''))
      .filter(Boolean)
      .join(' ');
  } else if (typeof messages === 'string') {
    text = messages;
  }
  const clean = text.trim();
  if (!clean) return fallbackTitle;

  const lower = clean.toLowerCase();

  // 1. Specific Iconic Philippine Species & Bird Groups
  const speciesRules = [
    { pattern: /\b(philippine eagle|pithecophaga jefferyi|monkey-eating eagle|eagle)\b/i, name: 'Philippine Eagle' },
    { pattern: /\b(walden'?s hornbill|kalaw|rufous hornbill|palawan hornbill|visayan hornbill|sulu hornbill|writhed hornbill|hornbill)\b/i, name: 'Philippine Hornbill' },
    { pattern: /\b(philippine cockatoo|red-vented cockatoo|katala|cockatoo)\b/i, name: 'Philippine Cockatoo' },
    { pattern: /\b(palawan peacock-pheasant|peacock pheasant|tandikan)\b/i, name: 'Palawan Peacock-Pheasant' },
    { pattern: /\b(cebu flowerpecker|flowerpecker)\b/i, name: 'Cebu Flowerpecker' },
    { pattern: /\b(bleeding-heart|luzon bleeding-heart|mindanao bleeding-heart|negros bleeding-heart)\b/i, name: 'Bleeding-Heart Pigeon' },
    { pattern: /\b(philippine duck|anas luzonica)\b/i, name: 'Philippine Duck' },
    { pattern: /\b(philippine falconet|falconet)\b/i, name: 'Philippine Falconet' },
    { pattern: /\b(indigo-banded kingfisher|spotted wood kingfisher|silvery kingfisher|kingfisher)\b/i, name: 'Philippine Kingfisher' },
    { pattern: /\b(steere'?s pitta|azure-breasted pitta|whiskered pitta|koch'?s pitta|pitta)\b/i, name: 'Philippine Pitta' },
    { pattern: /\b(philippine eagle-owl|giant scops owl|luzon scops owl|scops owl|owl)\b/i, name: 'Philippine Owl' },
    { pattern: /\b(black shama|white-browed shama|shama)\b/i, name: 'Philippine Shama' },
    { pattern: /\b(isabela oriole|oriole)\b/i, name: 'Isabela Oriole' },
    { pattern: /\b(philippine trogon|trogon)\b/i, name: 'Philippine Trogon' },
    { pattern: /\b(racquet-tail|blue-crowned racquet-tail|green racquet-tail)\b/i, name: 'Racquet-Tail Parrot' },
    { pattern: /\b(sunbird|metallic-winged sunbird|flaming sunbird)\b/i, name: 'Philippine Sunbird' },
    { pattern: /\b(woodpecker|sooty woodpecker|northern sooty woodpecker)\b/i, name: 'Philippine Woodpecker' },
    { pattern: /\b(coucal|black-hooded coucal|lesser coucal)\b/i, name: 'Philippine Coucal' },
  ];

  let matchedSpecies = null;
  for (const rule of speciesRules) {
    if (rule.pattern.test(lower)) {
      matchedSpecies = rule.name;
      break;
    }
  }

  // 2. Context Themes
  const isLaw = /\b(law|republic act|ra 9147|9147|penalt|fine|illegal|poach|cites|permit|jail|prosecut)\b/i.test(lower);
  const isEmergency = /\b(rescue|injured|hurt|orphan|traffick|cage|hotline|denr|report|surrender)\b/i.test(lower);
  const isIdentification = /\b(identif|photo|picture|spot|spotted|plumage|feathers|beak|color|what bird|which species)\b/i.test(lower);
  const isEndangered = /\b(endanger|threaten|extinct|critically|iucn|red list|vulnerable)\b/i.test(lower);
  const isHabitat = /\b(habitat|forest|canopy|rainforest|dipterocarp|mangrove|wetland|sanctuary|corridor|nest|nesting)\b/i.test(lower);
  const isFlyway = /\b(migrat|flyway|shorebird|east asian|candaba|olango|stopover)\b/i.test(lower);

  // 3. Geographic Cues (specific sanctuaries first, then islands)
  let locationTag = '';
  if (/\b(candaba)\b/i.test(lower)) locationTag = 'Candaba';
  else if (/\b(olango)\b/i.test(lower)) locationTag = 'Olango';
  else if (/\b(sierra madre)\b/i.test(lower)) locationTag = 'Sierra Madre';
  else if (/\b(palawan)\b/i.test(lower)) locationTag = 'Palawan';
  else if (/\b(cebu)\b/i.test(lower)) locationTag = 'Cebu';
  else if (/\b(panay|negros)\b/i.test(lower)) locationTag = 'Visayas';
  else if (/\b(mindanao|davao|kitanglad|apo)\b/i.test(lower)) locationTag = 'Mindanao';
  else if (/\b(luzon|bataan|subic)\b/i.test(lower)) locationTag = 'Luzon';
  else if (/\b(visayas)\b/i.test(lower)) locationTag = 'Visayas';

  // Compose concise Title
  if (matchedSpecies) {
    if (isIdentification) return `${matchedSpecies} Identification`;
    if (isLaw || isEmergency) return `${matchedSpecies} Protection & Rescue`;
    if (isHabitat) return `${matchedSpecies} Habitat & Nesting`;
    if (isEndangered) return `${matchedSpecies} Conservation Status`;
    if (locationTag) return `${locationTag} ${matchedSpecies}`;
    return `${matchedSpecies} Overview`;
  }

  if (isFlyway) return locationTag ? `${locationTag} Migratory Waterbirds` : 'Migratory Birds & Flyways';
  if (isLaw) return 'Philippine Wildlife Protection Laws';
  if (isEmergency) return 'Wildlife Rescue & Reporting';
  if (isEndangered) return locationTag ? `${locationTag} Endangered Birds` : 'Philippine Endangered Birds';
  if (isIdentification) return locationTag ? `${locationTag} Bird Identification` : 'Philippine Bird Identification';
  if (isHabitat) return locationTag ? `${locationTag} Bird Habitats` : 'Philippine Forest & Wetland Habitats';

  if (locationTag) return `${locationTag} Native Birdlife`;

  // Fallback: extract salient words (clean and concise, 3-5 words max)
  const tokens = clean
    .replace(/[^\w\s-]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !['what', 'which', 'where', 'when', 'could', 'would', 'should', 'about', 'there', 'their', 'hello', 'please', 'thanks', 'thank'].includes(w.toLowerCase()));

  if (tokens.length >= 2) {
    const candidate = tokens.slice(0, 4).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
    if (candidate.length >= 6 && candidate.length <= 40) {
      return candidate;
    }
  }

  return fallbackTitle;
}

export function formatJournalStatusLabel(status) {
  const normalized = String(status || 'unidentified').toLowerCase().trim();
  if (normalized === 'user_confirmed') return 'Confirmed';
  if (normalized === 'ai_suggested') return 'AI Suggested';
  return 'Unidentified';
}

export function buildProfileViewModel({
  user = null,
  profile = null,
  attempts = [],
  favorites = [],
  journalEntries = [],
} = {}) {
  const safeAttempts = Array.isArray(attempts) ? attempts : [];
  const safeFavorites = Array.isArray(favorites) ? favorites : [];
  const safeJournal = Array.isArray(journalEntries) ? journalEntries : [];

  const rawName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    'Bantay Ibon Learner';
  const fullName = String(rawName).trim() || 'Bantay Ibon Learner';

  const initials =
    fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') || 'BI';

  let joinedDate = 'Unavailable';
  if (user?.created_at) {
    const parsed = new Date(user.created_at);
    if (!Number.isNaN(parsed.getTime())) {
      joinedDate = parsed.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
  }

  const stats = computeLearningStats(safeAttempts, safeFavorites.length);

  return {
    fullName,
    email: String(user?.email || '').trim(),
    initials,
    joinedDate,
    favoritesCount: safeFavorites.length,
    journalCount: safeJournal.length,
    stats,
  };
}

export function filterQuizAttemptsByDifficulty(attempts, difficulty = 'all') {
  const list = Array.isArray(attempts) ? attempts : [];
  const cleanDiff = String(difficulty || 'all').toLowerCase().trim();
  if (!cleanDiff || cleanDiff === 'all') return list;
  return list.filter((a) => String(a.difficulty || '').toLowerCase().trim() === cleanDiff);
}

export function formatQuizAttemptDate(rawDate) {
  if (!rawDate) return 'Unavailable';
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return 'Unavailable';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function computeCollectionsPreview(items, maxCount = 4) {
  const list = Array.isArray(items) ? items : [];
  const max = Math.max(1, maxCount);
  const displayed = list.slice(0, max);
  const remaining = Math.max(0, list.length - displayed.length);
  return {
    displayed,
    total: list.length,
    remaining,
    hasMore: remaining > 0,
  };
}

export function resolveThemeState(rawValue) {
  const normalized = rawValue === 'dark' || rawValue === 'dusk' ? 'dark' : 'light';
  return {
    theme: normalized,
    legacyLight: normalized === 'dark' ? 'dusk' : 'day',
    colorScheme: normalized,
  };
}

export function evaluateInitialReveal(rect, viewportHeight = 900) {
  if (!rect || typeof rect.top !== 'number' || typeof rect.bottom !== 'number') {
    return 'observe';
  }
  const safeVh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 900;
  if (rect.top < safeVh * 0.94 && rect.bottom > 0) {
    return 'reveal';
  }
  return 'observe';
}

export function isCompletelyOutsideViewport(rect, viewportHeight = 900) {
  if (!rect || typeof rect.top !== 'number' || typeof rect.bottom !== 'number') {
    return false;
  }
  const safeVh = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 900;
  return rect.bottom <= 0 || rect.top >= safeVh;
}

export function isNearPageBottom({ innerHeight = 900, scrollY = 0, scrollHeight = 900, threshold = 24 } = {}) {
  const vh = Number(innerHeight) || 0;
  const sy = Number(scrollY) || 0;
  const sh = Number(scrollHeight) || 0;
  if (sh <= 0) return false;
  return vh + sy >= sh - Math.max(0, Number(threshold) || 0);
}

const EXPLORE_BASE_PATH = '/src/pages/explore/explore.html';
const ALLOWED_EXPLORE_SORTS = new Set(['name-asc', 'name-desc', 'status', 'recent']);

export function parseExploreUrlState(searchString = '') {
  const raw = typeof searchString === 'string' ? searchString : '';
  const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw);
  const rawPage = Number.parseInt(params.get('page') || '1', 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const query = String(params.get('q') || '');
  const status = String(params.get('status') || 'all').trim() || 'all';
  const rawSort = String(params.get('sort') || 'name-asc').trim();
  const sort = ALLOWED_EXPLORE_SORTS.has(rawSort) ? rawSort : 'name-asc';
  return { page, query, status, sort };
}

export function buildExploreUrl(state = {}, basePath = EXPLORE_BASE_PATH) {
  const pageNum = Number.parseInt(String(state?.page ?? 1), 10);
  const page = Number.isFinite(pageNum) && pageNum >= 1 ? pageNum : 1;
  const query = String(state?.query || '');
  const status = String(state?.status || 'all').trim() || 'all';
  const rawSort = String(state?.sort || 'name-asc').trim();
  const sort = ALLOWED_EXPLORE_SORTS.has(rawSort) ? rawSort : 'name-asc';

  const params = new URLSearchParams();
  if (page > 1) params.set('page', String(page));
  if (query.trim()) params.set('q', query);
  if (status !== 'all') params.set('status', status);
  if (sort !== 'name-asc') params.set('sort', sort);

  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function isSafeExploreReturnUrl(candidate) {
  if (!candidate || typeof candidate !== 'string') return false;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith(EXPLORE_BASE_PATH)) return false;
  const nextChar = trimmed.charAt(EXPLORE_BASE_PATH.length);
  return nextChar === '' || nextChar === '?';
}

export function buildSpeciesDetailUrl(speciesId, exploreReturnUrl = '') {
  const base = `/src/pages/species-detail/species-detail.html?id=${encodeURIComponent(speciesId || '')}`;
  if (isSafeExploreReturnUrl(exploreReturnUrl)) {
    return `${base}&return=${encodeURIComponent(exploreReturnUrl.trim())}`;
  }
  return base;
}

export function resolveExploreBackUrl({ returnParam = '', referrer = '', savedExploreUrl = '' } = {}) {
  if (isSafeExploreReturnUrl(returnParam)) {
    return returnParam.trim();
  }
  if (referrer && typeof referrer === 'string') {
    try {
      const parsed = new URL(referrer, 'https://bantay-ibon.local');
      const rel = `${parsed.pathname}${parsed.search}`;
      if (isSafeExploreReturnUrl(rel)) {
        return rel;
      }
    } catch {
      // ignore malformed referrer
    }
  }
  if (isSafeExploreReturnUrl(savedExploreUrl)) {
    return savedExploreUrl.trim();
  }
  return EXPLORE_BASE_PATH;
}

export function hasConservationCardImage(item) {
  if (!item || typeof item !== 'object') return false;
  const raw = item.image_path ?? item.image_url ?? '';
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return lower !== 'null' && lower !== 'undefined';
}

export function sortConservationResourcesByImage(resources = []) {
  if (!Array.isArray(resources) || resources.length === 0) return [];
  const withImages = [];
  const withoutImages = [];
  for (const item of resources) {
    if (!item || typeof item !== 'object') continue;
    if (hasConservationCardImage(item)) {
      withImages.push(item);
    } else {
      withoutImages.push(item);
    }
  }
  return [...withImages, ...withoutImages];
}

export function buildFavoriteButtonState(speciesName = 'species', isFavorited = false) {
  const cleanName = String(speciesName || 'species').trim() || 'species';
  const active = Boolean(isFavorited);
  return {
    isFavorited: active,
    ariaPressed: active ? 'true' : 'false',
    ariaLabel: active
      ? `Remove ${cleanName} from favorite species`
      : `Save ${cleanName} to favorite species`,
    title: active ? 'Saved to Favorite Species' : 'Save to Favorite Species',
  };
}

export function shouldHandleFavoriteBroadcast(payload, localSenderId) {
  if (!payload || typeof payload !== 'object') return true;
  if (payload.senderId && localSenderId && payload.senderId === localSenderId) {
    return false;
  }
  return true;
}

export function applyFavoriteSetChange(favoriteIds, speciesId, shouldFavorite) {
  const next = new Set(favoriteIds instanceof Set ? favoriteIds : Array.isArray(favoriteIds) ? favoriteIds : []);
  if (!speciesId) return next;
  if (shouldFavorite) {
    next.add(speciesId);
  } else {
    next.delete(speciesId);
  }
  return next;
}

export function shuffleQuizQuestions(questions = [], { previousOrderIds = [], rng = Math.random } = {}) {
  if (!Array.isArray(questions) || questions.length === 0) return [];

  // Ensure each question appears only once per game
  const seenIds = new Set();
  const unique = [];
  for (const q of questions) {
    if (!q || !q.id) continue;
    const key = String(q.id);
    if (seenIds.has(key)) continue;
    seenIds.add(key);
    unique.push(q);
  }

  if (unique.length <= 1) {
    return unique;
  }

  const prevIds = Array.isArray(previousOrderIds) ? previousOrderIds.map((id) => String(id)) : [];
  const matchesPrevious = (list) => {
    if (prevIds.length !== list.length) return false;
    for (let i = 0; i < list.length; i += 1) {
      if (String(list[i].id) !== prevIds[i]) return false;
    }
    return true;
  };

  const fisherYates = (arr) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const rand = typeof rng === 'function' ? Number(rng()) : Math.random();
      const clamped = Number.isFinite(rand) ? Math.min(0.999999999999, Math.max(0, rand)) : 0;
      const j = Math.floor(clamped * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  };

  let shuffled = fisherYates(unique);
  let attempts = 0;
  while (matchesPrevious(shuffled) && attempts < 8) {
    shuffled = fisherYates(unique);
    attempts += 1;
  }

  // Deterministic guarantee when length >= 2 if RNG happened to reproduce previous order
  if (matchesPrevious(shuffled)) {
    const rotated = [...shuffled.slice(1), shuffled[0]];
    shuffled = rotated;
  }

  return shuffled;
}

export function extractAuthUrlError(locationObj) {
  if (!locationObj) return null;
  let search = '';
  let hash = '';
  if (typeof locationObj === 'string') {
    try {
      const parsed = new URL(locationObj, 'https://bantay-ibon.local');
      search = parsed.search || '';
      hash = parsed.hash || '';
    } catch {
      return null;
    }
  } else {
    search = String(locationObj.search || '');
    hash = String(locationObj.hash || '');
  }

  const searchParams = new URLSearchParams(search.replace(/^\?/, ''));
  const hashParams = new URLSearchParams(hash.replace(/^#/, ''));

  const errorCode =
    hashParams.get('error_code') ||
    searchParams.get('error_code') ||
    hashParams.get('error') ||
    searchParams.get('error') ||
    '';
  const errorDesc =
    hashParams.get('error_description') ||
    searchParams.get('error_description') ||
    '';

  if (!errorCode && !errorDesc) return null;

  return {
    code: errorCode || 'auth_error',
    message:
      errorDesc ||
      'This password reset link is invalid or has expired. Please request a new recovery link.',
  };
}

export function parsePasswordRecoveryInput(rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return { kind: 'invalid', message: 'Please paste a password recovery link or URL.' };
  }

  let searchParams = new URLSearchParams();
  let hashParams = new URLSearchParams();

  if (trimmed.startsWith('#')) {
    hashParams = new URLSearchParams(trimmed.slice(1));
  } else if (trimmed.startsWith('?')) {
    searchParams = new URLSearchParams(trimmed.slice(1));
  } else if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    try {
      const parsed = new URL(trimmed, 'https://bantay-ibon.local');
      searchParams = new URLSearchParams(parsed.search.replace(/^\?/, ''));
      hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
    } catch {
      return { kind: 'invalid', message: 'Invalid recovery link format.' };
    }
  } else if (trimmed.includes('=')) {
    searchParams = new URLSearchParams(trimmed);
  } else {
    return { kind: 'invalid', message: 'No valid password recovery token was found in that link.' };
  }

  const errorCode =
    hashParams.get('error_code') ||
    searchParams.get('error_code') ||
    hashParams.get('error') ||
    searchParams.get('error');
  const errorDesc =
    hashParams.get('error_description') ||
    searchParams.get('error_description');
  if (errorCode || errorDesc) {
    return {
      kind: 'error',
      message: errorDesc || 'This password reset link is invalid or has expired. Please request a fresh recovery link.',
    };
  }

  const accessToken = hashParams.get('access_token') || searchParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token') || '';
  if (accessToken) {
    return {
      kind: 'session_tokens',
      accessToken,
      refreshToken,
    };
  }

  const tokenHash =
    searchParams.get('token_hash') ||
    hashParams.get('token_hash') ||
    searchParams.get('token') ||
    hashParams.get('token');
  if (tokenHash) {
    return {
      kind: 'token_hash',
      tokenHash,
    };
  }

  const code = searchParams.get('code') || hashParams.get('code');
  if (code) {
    return {
      kind: 'pkce_code',
      code,
    };
  }

  return { kind: 'invalid', message: 'No valid password recovery token was found in that link.' };
}

export function detectRecoveryRedirectFromUrl(locationObj) {
  if (!locationObj) return null;
  const pathname = String(locationObj.pathname || '');
  if (pathname.includes('reset-password')) return null;

  const search = String(locationObj.search || '');
  const hash = String(locationObj.hash || '');
  const searchParams = new URLSearchParams(search.replace(/^\?/, ''));
  const hashParams = new URLSearchParams(hash.replace(/^#/, ''));

  const type = hashParams.get('type') || searchParams.get('type') || '';
  const hasRecoveryTokens = Boolean(
    hashParams.get('access_token') ||
      searchParams.get('token_hash') ||
      hashParams.get('token_hash')
  );

  if (type === 'recovery' && (hasRecoveryTokens || searchParams.get('code') || hashParams.get('error'))) {
    return `/src/pages/reset-password/reset-password.html${search}${hash}`;
  }
  return null;
}

export const GEMINI_TEXT_MODEL_CHAIN = [
  { model: 'gemini-3.1-flash-lite', thinkingLevel: 'MINIMAL' },
  { model: 'gemini-4-hydrogen', thinkingLevel: 'LOW' },
  { model: 'gemini-3.5-flash-lite', thinkingLevel: 'MINIMAL' },
];

export const GEMINI_VISION_MODEL_CHAIN = [
  { model: 'gemini-3.1-flash-lite', thinkingLevel: 'LOW' },
  { model: 'gemini-3.5-flash-lite', thinkingLevel: 'MINIMAL' },
  { model: 'gemini-4-hydrogen', thinkingLevel: 'LOW' },
];

export function inferImageMimeType(pathOrName, fallback = 'image/jpeg') {
  const lower = String(pathOrName || '').trim().toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return fallback;
}

export async function executeGeminiWithFallback({
  attempts = GEMINI_TEXT_MODEL_CHAIN,
  executeAttempt,
  onRetry,
  shouldAbort,
  sleepFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  baseDelayMs = 250,
}) {
  if (!Array.isArray(attempts) || attempts.length === 0) {
    throw new Error('No Gemini model attempts configured.');
  }
  let lastErr = null;
  for (let i = 0; i < attempts.length; i += 1) {
    if (shouldAbort?.()) {
      return undefined;
    }
    const step = attempts[i];
    try {
      return await executeAttempt(step, i);
    } catch (err) {
      lastErr = err;
      if (shouldAbort?.()) {
        return undefined;
      }
      if (err?.__nonRetryableAfterOutput) {
        throw err;
      }
      const mapped = formatGeminiApiError(err);
      const status = Number(err?.status || err?.statusCode || err?.error?.code || 0);
      const canFallback = mapped.retryable || status === 404;
      if (!canFallback || i === attempts.length - 1) {
        throw err;
      }
      const delayMs = Math.min(1500, Math.round(baseDelayMs * Math.pow(1.6, i)));
      onRetry?.(step, err, delayMs, i);
      if (delayMs > 0) {
        await sleepFn(delayMs);
      }
    }
  }
  throw lastErr;
}

