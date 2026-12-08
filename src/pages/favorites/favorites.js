import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { fetchUserFavorites, removeFavorite, subscribeFavoriteUpdates } from '../../shared/js/services/favorites-service.js';
import { renderBirdCard } from '../../shared/js/components/bird-card.js';
import { attachImageErrorHandlers } from '../../shared/js/components/image-loader.js';
import { showToast } from '../../shared/js/components/toast.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

let currentUserId = null;

async function initFavoritesPage() {
  const { authContext } = await initPublicPage({ pageKey: 'favorites' });
  const root = document.getElementById('favorites-root');

  if (!authContext?.user) {
    root.className = '';
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">Sign In to View Favorites</h2>
        <p class="empty-state__desc">Save Philippine bird species to your personal favorites list after signing in.</p>
        <a href="/src/pages/login/login.html?next=${encodeURIComponent('/src/pages/favorites/favorites.html')}" class="btn btn-primary" style="margin-top:8px;">Sign In</a>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  currentUserId = authContext.user.id;
  await loadAndRender();

  subscribeFavoriteUpdates(() => {
    if (currentUserId) loadAndRender();
  });
}

async function loadAndRender() {
  const root = document.getElementById('favorites-root');
  const { data, error } = await fetchUserFavorites(currentUserId);

  if (error) {
    root.className = '';
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">Unable to Load Favorites</h2>
        <p class="empty-state__desc">${escapeHtml(error)}</p>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  const validItems = (data || []).filter((row) => row.species);
  if (validItems.length === 0) {
    root.className = '';
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">No Favorite Species Saved Yet</h2>
        <p class="empty-state__desc">Browse the Explore Birds directory and select the bird icon on any species to bookmark it here.</p>
        <a href="/src/pages/explore/explore.html" class="btn btn-primary" style="margin-top:8px;">Explore Birds</a>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  root.className = 'species-grid';
  root.innerHTML = validItems
    .map((row, idx) =>
      renderBirdCard(row.species, {
        isAuthenticated: true,
        isFavorited: true,
        showFavoriteBtn: true,
        reveal: true,
        revealDelay: idx % 3,
      })
    )
    .join('');

  attachImageErrorHandlers(root);
  observeRevealElements(root);
  root.querySelectorAll('[data-favorite-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const speciesId = btn.getAttribute('data-favorite-toggle');
      btn.disabled = true;
      try {
        await removeFavorite(currentUserId, speciesId);
        showToast('Species removed from favorites.', 'success');
        await loadAndRender();
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
      }
    });
  });
}

initFavoritesPage();
