import { initPublicPage } from '../../shared/js/app-init.js';
import {
  applyFavoriteSetChange,
  buildExploreUrl,
  buildFavoriteButtonState,
  escapeHtml,
  filterAndSortSpecies,
  paginateItems,
  parseExploreUrlState,
} from '../../shared/js/utils/pure-logic.js';
import { fetchPublishedSpecies } from '../../shared/js/services/species-service.js';
import { addFavorite, fetchFavoriteSpeciesIds, removeFavorite, subscribeFavoriteUpdates } from '../../shared/js/services/favorites-service.js';
import { renderBirdCard } from '../../shared/js/components/bird-card.js';
import { attachImageErrorHandlers } from '../../shared/js/components/image-loader.js';
import { showToast } from '../../shared/js/components/toast.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

const PAGE_SIZE = 12;
const EXPLORE_NAV_STORAGE_KEY = 'bantay_ibon_explore_nav';

let allSpecies = [];
let favoriteIds = new Set();
const pendingFavoriteIds = new Set();
let currentUserId = null;
let loadError = null;
let hasRestoredScroll = false;

const initialUrlState = parseExploreUrlState(window.location.search);
const state = {
  query: initialUrlState.query,
  status: initialUrlState.status,
  sort: initialUrlState.sort,
  page: initialUrlState.page,
};

function saveExploreNavSnapshot({ restoreOnReturn = false } = {}) {
  try {
    const payload = {
      url: buildExploreUrl(state),
      scrollY: window.scrollY || window.pageYOffset || 0,
      restoreOnReturn,
    };
    window.sessionStorage.setItem(EXPLORE_NAV_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

function syncUrlState({ push = false } = {}) {
  const nextUrl = buildExploreUrl(state);
  const currentRel = `${window.location.pathname}${window.location.search}`;
  if (nextUrl === currentRel) return;
  try {
    if (push) {
      window.history.pushState({ exploreState: { ...state } }, '', nextUrl);
    } else {
      window.history.replaceState({ exploreState: { ...state } }, '', nextUrl);
    }
  } catch {
    // ignore history errors
  }
}

function syncControlsFromState() {
  const searchInput = document.getElementById('species-search');
  const sortSelect = document.getElementById('species-sort');
  const filterBtns = document.querySelectorAll('[data-status-filter]');

  if (searchInput && searchInput.value !== state.query) {
    searchInput.value = state.query;
  }
  if (sortSelect && sortSelect.value !== state.sort) {
    sortSelect.value = state.sort;
  }
  filterBtns.forEach((b) => {
    const active = (b.getAttribute('data-status-filter') || 'all') === state.status;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function isBackForwardNavigation() {
  try {
    const entries = window.performance?.getEntriesByType?.('navigation');
    if (Array.isArray(entries) && entries.length > 0) {
      return entries[0].type === 'back_forward';
    }
  } catch {
    // ignore
  }
  return false;
}

function maybeRestoreScrollPosition() {
  if (hasRestoredScroll) return;
  hasRestoredScroll = true;

  try {
    const raw = window.sessionStorage.getItem(EXPLORE_NAV_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    const currentUrl = buildExploreUrl(state);
    if (!saved || saved.url !== currentUrl) return;
    if (!saved.restoreOnReturn && !isBackForwardNavigation()) return;

    const targetY = Number(saved.scrollY);
    if (Number.isFinite(targetY) && targetY > 0) {
      window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
    }
    saved.restoreOnReturn = false;
    window.sessionStorage.setItem(EXPLORE_NAV_STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // ignore storage/scroll errors
  }
}

async function initExplore() {
  syncControlsFromState();

  const searchInput = document.getElementById('species-search');
  const sortSelect = document.getElementById('species-sort');
  const clearBtn = document.getElementById('clear-filters-btn');
  const filterBtns = document.querySelectorAll('[data-status-filter]');
  const gridEl = document.getElementById('explore-grid');

  gridEl?.addEventListener('click', (event) => {
    const favBtn = event.target?.closest?.('[data-favorite-toggle]');
    if (favBtn) {
      event.preventDefault();
      event.stopPropagation();
      handleFavoriteToggle(favBtn);
      return;
    }

    const anchor = event.target?.closest?.('a[href*="species-detail.html"]');
    if (anchor) {
      saveExploreNavSnapshot({ restoreOnReturn: true });
    }
  });

  window.addEventListener('pagehide', () => {
    let keepRestore = false;
    try {
      const raw = window.sessionStorage.getItem(EXPLORE_NAV_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        keepRestore = Boolean(parsed?.restoreOnReturn);
      }
    } catch {
      keepRestore = false;
    }
    saveExploreNavSnapshot({ restoreOnReturn: keepRestore });
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      observeRevealElements(document);
    }
  });

  window.addEventListener('popstate', () => {
    const next = parseExploreUrlState(window.location.search);
    state.query = next.query;
    state.status = next.status;
    state.sort = next.sort;
    state.page = next.page;
    syncControlsFromState();
    renderResults({ syncUrl: false });
  });

  searchInput.addEventListener('input', () => {
    const nextQuery = searchInput.value;
    if (nextQuery === state.query) return;
    state.query = nextQuery;
    state.page = 1;
    renderResults({ syncUrl: true });
  });

  sortSelect.addEventListener('change', () => {
    const nextSort = sortSelect.value;
    if (nextSort === state.sort) return;
    state.sort = nextSort;
    state.page = 1;
    renderResults({ syncUrl: true });
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextStatus = btn.getAttribute('data-status-filter') || 'all';
      if (nextStatus === state.status) return;
      state.status = nextStatus;
      state.page = 1;
      syncControlsFromState();
      renderResults({ syncUrl: true });
    });
  });

  clearBtn.addEventListener('click', () => {
    state.query = '';
    state.status = 'all';
    state.sort = 'name-asc';
    state.page = 1;
    syncControlsFromState();
    renderResults({ syncUrl: true });
  });

  const [{ authContext }, speciesRes] = await Promise.all([
    initPublicPage({ pageKey: 'explore' }),
    fetchPublishedSpecies(),
  ]);

  currentUserId = authContext?.user?.id || null;
  favoriteIds = currentUserId ? await fetchFavoriteSpeciesIds(currentUserId) : new Set();

  allSpecies = speciesRes.data || [];
  loadError = speciesRes.error;
  renderResults({ syncUrl: true, restoreScroll: true });

  subscribeFavoriteUpdates(async (payload) => {
    if (!currentUserId) return;
    if (payload && typeof payload.speciesId === 'string' && typeof payload.isFavorited === 'boolean') {
      favoriteIds = applyFavoriteSetChange(favoriteIds, payload.speciesId, payload.isFavorited);
      syncAllFavoriteButtons(gridEl);
      return;
    }
    favoriteIds = await fetchFavoriteSpeciesIds(currentUserId);
    syncAllFavoriteButtons(gridEl);
  });
}

function renderResults({ syncUrl = true, pushHistory = false, restoreScroll = false } = {}) {
  const grid = document.getElementById('explore-grid');
  const countEl = document.getElementById('explore-count');
  const paginationEl = document.getElementById('explore-pagination');

  if (loadError) {
    countEl.textContent = '0 species';
    grid.className = '';
    grid.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">Unable to Load Bird Species</h2>
        <p class="empty-state__desc">${escapeHtml(loadError)}</p>
      </div>
    `;
    paginationEl.innerHTML = '';
    observeRevealElements(grid);
    return;
  }

  const filtered = filterAndSortSpecies(allSpecies, state);
  const paged = paginateItems(filtered, state.page, PAGE_SIZE);
  state.page = paged.page;

  if (syncUrl) {
    syncUrlState({ push: pushHistory });
  }

  const currentExploreUrl = buildExploreUrl(state);
  countEl.textContent = `${paged.totalItems} species found`;

  if (paged.totalItems === 0) {
    grid.className = '';
    grid.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">${allSpecies.length === 0 ? 'No Species Published Yet' : 'No Matching Species'}</h2>
        <p class="empty-state__desc">
          ${
            allSpecies.length === 0
              ? 'Published bird species from the Supabase database will appear here once available.'
              : 'Try adjusting your search keywords or clearing your conservation status filter.'
          }
        </p>
      </div>
    `;
    paginationEl.innerHTML = '';
    saveExploreNavSnapshot({ restoreOnReturn: false });
    observeRevealElements(grid);
    return;
  }

  grid.className = 'species-grid';
  grid.innerHTML = paged.items
    .map((sp, idx) =>
      renderBirdCard(sp, {
        isAuthenticated: Boolean(currentUserId),
        isFavorited: favoriteIds.has(sp.id),
        reveal: true,
        revealDelay: idx % 3,
        returnUrl: currentExploreUrl,
      })
    )
    .join('');

  attachImageErrorHandlers(grid);
  renderPagination(paginationEl, paged);
  if (restoreScroll) {
    maybeRestoreScrollPosition();
  }
  saveExploreNavSnapshot({ restoreOnReturn: false });
  observeRevealElements(grid.parentElement || grid);
}

function syncFavoriteButtonUi(btn, isFavorited) {
  if (!btn) return;
  const card = btn.closest('.bird-card');
  const birdName = card?.querySelector('.bird-card__title')?.textContent?.trim() || 'species';
  const nextState = buildFavoriteButtonState(birdName, isFavorited);

  btn.classList.toggle('is-favorited', nextState.isFavorited);
  btn.setAttribute('aria-pressed', nextState.ariaPressed);
  btn.setAttribute('aria-label', nextState.ariaLabel);
  btn.title = nextState.title;
}

function syncAllFavoriteButtons(root = document.getElementById('explore-grid')) {
  if (!root) return;
  root.querySelectorAll('[data-favorite-toggle]').forEach((btn) => {
    const speciesId = btn.getAttribute('data-favorite-toggle');
    if (!speciesId || pendingFavoriteIds.has(speciesId)) return;
    syncFavoriteButtonUi(btn, favoriteIds.has(speciesId));
  });
}

async function handleFavoriteToggle(btn) {
  if (!currentUserId) {
    showToast('Please sign in to save favorite species.', 'info');
    return;
  }

  const speciesId = btn.getAttribute('data-favorite-toggle');
  if (!speciesId || pendingFavoriteIds.has(speciesId)) {
    return;
  }

  const wasFavorited = favoriteIds.has(speciesId);
  const nextFavorited = !wasFavorited;

  pendingFavoriteIds.add(speciesId);
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');

  // Immediately update local state and icon without re-rendering the grid
  favoriteIds = applyFavoriteSetChange(favoriteIds, speciesId, nextFavorited);
  syncFavoriteButtonUi(btn, nextFavorited);

  try {
    if (wasFavorited) {
      await removeFavorite(currentUserId, speciesId);
      showToast('Removed from your favorite species.', 'success');
    } else {
      await addFavorite(currentUserId, speciesId);
      showToast('Your favorite species has been saved.', 'success');
    }
  } catch (err) {
    // Roll back optimistic state on error without disturbing scroll or pagination
    favoriteIds = applyFavoriteSetChange(favoriteIds, speciesId, wasFavorited);
    syncFavoriteButtonUi(btn, wasFavorited);
    showToast(err?.message || 'Unable to update your favorite species. Please try again.', 'error');
  } finally {
    pendingFavoriteIds.delete(speciesId);
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    syncFavoriteButtonUi(btn, favoriteIds.has(speciesId));
  }
}

function renderPagination(container, paged) {
  if (paged.totalPages <= 1) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = `
    <button type="button" class="btn btn-sm btn-secondary" ${paged.hasPrev ? '' : 'disabled'} data-page="${paged.page - 1}">Previous</button>
    <span class="tabular-nums" style="font-size:0.9rem; color:var(--muted);">Page ${paged.page} of ${paged.totalPages}</span>
    <button type="button" class="btn btn-sm btn-secondary" ${paged.hasNext ? '' : 'disabled'} data-page="${paged.page + 1}">Next</button>
  `;
  container.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextPage = Number(btn.getAttribute('data-page'));
      if (!Number.isFinite(nextPage) || nextPage === state.page) return;
      state.page = nextPage;
      renderResults({ syncUrl: true, pushHistory: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

initExplore();

