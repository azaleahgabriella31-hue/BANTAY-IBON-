import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml, filterAndSortSpecies, paginateItems } from '../../shared/js/utils/pure-logic.js';
import { fetchPublishedSpecies } from '../../shared/js/services/species-service.js';
import { addFavorite, fetchFavoriteSpeciesIds, removeFavorite, subscribeFavoriteUpdates } from '../../shared/js/services/favorites-service.js';
import { renderBirdCard } from '../../shared/js/components/bird-card.js';
import { attachImageErrorHandlers } from '../../shared/js/components/image-loader.js';
import { showToast } from '../../shared/js/components/toast.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

const PAGE_SIZE = 12;

let allSpecies = [];
let favoriteIds = new Set();
let currentUserId = null;
let loadError = null;

const state = {
  query: '',
  status: 'all',
  sort: 'name-asc',
  page: 1,
};

async function initExplore() {
  const { authContext } = await initPublicPage({ pageKey: 'explore' });
  currentUserId = authContext?.user?.id || null;

  const searchInput = document.getElementById('species-search');
  const sortSelect = document.getElementById('species-sort');
  const clearBtn = document.getElementById('clear-filters-btn');
  const filterBtns = document.querySelectorAll('[data-status-filter]');

  searchInput.addEventListener('input', () => {
    state.query = searchInput.value;
    state.page = 1;
    renderResults();
  });

  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    state.page = 1;
    renderResults();
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.status = btn.getAttribute('data-status-filter') || 'all';
      state.page = 1;
      filterBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      renderResults();
    });
  });

  clearBtn.addEventListener('click', () => {
    state.query = '';
    state.status = 'all';
    state.sort = 'name-asc';
    state.page = 1;
    searchInput.value = '';
    sortSelect.value = 'name-asc';
    filterBtns.forEach((b) => {
      const active = b.getAttribute('data-status-filter') === 'all';
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    renderResults();
  });

  const [speciesRes, favIds] = await Promise.all([
    fetchPublishedSpecies(),
    currentUserId ? fetchFavoriteSpeciesIds(currentUserId) : Promise.resolve(new Set()),
  ]);

  allSpecies = speciesRes.data || [];
  loadError = speciesRes.error;
  favoriteIds = favIds;
  renderResults();

  subscribeFavoriteUpdates(async () => {
    if (!currentUserId) return;
    favoriteIds = await fetchFavoriteSpeciesIds(currentUserId);
    renderResults();
  });
}

function renderResults() {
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
      })
    )
    .join('');

  attachImageErrorHandlers(grid);
  bindFavoriteButtons(grid);
  renderPagination(paginationEl, paged);
  observeRevealElements(grid.parentElement || grid);
}

function bindFavoriteButtons(root) {
  root.querySelectorAll('[data-favorite-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!currentUserId) {
        showToast('Please sign in to save favorite species.', 'info');
        return;
      }
      const speciesId = btn.getAttribute('data-favorite-toggle');
      const isFav = favoriteIds.has(speciesId);
      btn.disabled = true;
      try {
        if (isFav) {
          await removeFavorite(currentUserId, speciesId);
          favoriteIds.delete(speciesId);
          showToast('Removed from your favorite species.', 'success');
        } else {
          await addFavorite(currentUserId, speciesId);
          favoriteIds.add(speciesId);
          showToast('Your favorite species has been saved.', 'success');
        }
        renderResults();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });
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
      state.page = Number(btn.getAttribute('data-page'));
      renderResults();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

initExplore();
