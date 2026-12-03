import { initPublicPage } from '../../shared/js/app-init.js';
import { getCurrentUserContext } from '../../shared/js/auth/auth-service.js';
import { escapeHtml, selectBirdOfTheDay } from '../../shared/js/utils/pure-logic.js';
import { fetchPublishedSpecies, getBirdImageUrl } from '../../shared/js/services/species-service.js';
import { fetchConservationResources } from '../../shared/js/services/conservation-service.js';
import { addFavorite, fetchFavoriteSpeciesIds, removeFavorite, subscribeFavoriteUpdates } from '../../shared/js/services/favorites-service.js';
import { renderStatusLabel } from '../../shared/js/components/status-badge.js';
import { renderImageWithFallback, attachImageErrorHandlers } from '../../shared/js/components/image-loader.js';
import { renderBirdCard } from '../../shared/js/components/bird-card.js';
import { showToast } from '../../shared/js/components/toast.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

const BIRD_JOURNAL_URL = '/src/pages/bird-journal/bird-journal.html';
const LOGIN_TO_JOURNAL_URL = `/src/pages/login/login.html?next=${encodeURIComponent(BIRD_JOURNAL_URL)}`;

let homeUserId = null;
let homeFavoriteIds = new Set();
let currentBotdPick = null;

function bindRecordSightingsButton(initialUser) {
  const btn = document.getElementById('home-record-sightings-btn');
  if (!btn) return;

  btn.href = initialUser ? BIRD_JOURNAL_URL : LOGIN_TO_JOURNAL_URL;

  btn.addEventListener('click', async (e) => {
    e.preventDefault();
    try {
      const context = await getCurrentUserContext();
      if (context?.session && context?.user) {
        window.location.href = BIRD_JOURNAL_URL;
      } else {
        window.location.href = LOGIN_TO_JOURNAL_URL;
      }
    } catch {
      window.location.href = LOGIN_TO_JOURNAL_URL;
    }
  });
}

function initHeroEagleExperience() {
  const hero = document.getElementById('hero-eagle-section');
  const canvas = document.getElementById('hero-rainforest-particles');
  if (!hero) return;

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

  // 3. Smooth interactive mouse/pointer parallax depth across rainforest layers
  if (!prefersReducedMotion) {
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = null;

    const tickParallax = () => {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      hero.style.setProperty('--px', currentX.toFixed(4));
      hero.style.setProperty('--py', currentY.toFixed(4));

      if (Math.abs(targetX - currentX) > 0.001 || Math.abs(targetY - currentY) > 0.001) {
        rafId = window.requestAnimationFrame(tickParallax);
      } else {
        rafId = null;
      }
    };

    const scheduleParallax = () => {
      if (!rafId) rafId = window.requestAnimationFrame(tickParallax);
    };

    hero.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      scheduleParallax();
    });

    hero.addEventListener('pointerleave', () => {
      targetX = 0;
      targetY = 0;
      scheduleParallax();
    });
  }

  // 4. Subtle sunlit rainforest canopy particles (graceful fallback if canvas unsupported)
  if (canvas && !prefersReducedMotion) {
    let ctx = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }

    if (ctx) {
      let width = 0;
      let height = 0;
      const particles = Array.from({ length: 28 }, (_, i) => ({
        x: (i * 0.037) % 1,
        y: (i * 0.061) % 1,
        r: 1 + (i % 3) * 0.7,
        vx: 0.00012 + (i % 4) * 0.00004,
        vy: -0.00018 - (i % 3) * 0.00005,
        alpha: 0.14 + (i % 5) * 0.06,
      }));

      const resizeCanvas = () => {
        const rect = hero.getBoundingClientRect();
        width = Math.max(1, Math.floor(rect.width));
        height = Math.max(1, Math.floor(rect.height));
        canvas.width = width;
        canvas.height = height;
      };

      resizeCanvas();
      window.addEventListener('resize', resizeCanvas);

      let heroVisible = true;
      let timerId = null;
      let rafId = null;
      let lastDraw = 0;

      const scheduleParticleTick = () => {
        if (timerId || rafId || !heroVisible || document.hidden) return;
        timerId = window.setTimeout(() => {
          timerId = null;
          if (!heroVisible || document.hidden) return;
          rafId = window.requestAnimationFrame(drawParticles);
        }, 42);
      };

      const drawParticles = (now) => {
        rafId = null;
        if (heroVisible && !document.hidden && width > 0 && height > 0) {
          lastDraw = now;
          ctx.clearRect(0, 0, width, height);
          for (const p of particles) {
            p.x = (p.x + p.vx + 1) % 1;
            p.y = (p.y + p.vy + 1) % 1;
            ctx.beginPath();
            ctx.arc(p.x * width, p.y * height, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(246, 241, 231, ${p.alpha})`;
            ctx.fill();
          }
        }
        scheduleParticleTick();
      };

      if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver(
          (entries) => {
            heroVisible = entries.some((entry) => entry.isIntersecting);
            if (heroVisible) scheduleParticleTick();
          },
          { threshold: 0.05 }
        );
        observer.observe(hero);
      }

      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && heroVisible) scheduleParticleTick();
      });

      void lastDraw;
      scheduleParticleTick();
    }
  }
}

function updateBotdFavoriteButton() {
  const btn = document.getElementById('botd-favorite-btn');
  if (!btn) return;
  if (!currentBotdPick) {
    btn.hidden = true;
    return;
  }

  btn.hidden = false;
  const isFav = homeFavoriteIds.has(currentBotdPick.id);
  const labelEl = btn.querySelector('.botd-fav-btn__label');
  const birdName = currentBotdPick.common_name || 'Bird of the Day';

  btn.classList.toggle('is-favorited', isFav);
  btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
  btn.setAttribute(
    'aria-label',
    isFav ? `Remove ${birdName} from Favorite Species` : `Save ${birdName} to Favorite Species`
  );
  btn.title = isFav ? 'Saved to Favorite Species' : 'Save to Favorite Species';
  if (labelEl) {
    labelEl.hidden = !isFav;
  }
}

function bindBotdFavoriteButton() {
  const btn = document.getElementById('botd-favorite-btn');
  if (!btn || btn.dataset.bound === 'true') return;
  btn.dataset.bound = 'true';

  btn.addEventListener('click', async () => {
    if (!currentBotdPick) return;
    if (!homeUserId) {
      showToast('Please sign in to save favorite species.', 'info');
      window.location.href = `/src/pages/login/login.html?next=${encodeURIComponent(window.location.pathname)}`;
      return;
    }

    const speciesId = currentBotdPick.id;
    const isFav = homeFavoriteIds.has(speciesId);
    btn.disabled = true;
    try {
      if (isFav) {
        await removeFavorite(homeUserId, speciesId);
        homeFavoriteIds.delete(speciesId);
        showToast('Removed from your favorite species.', 'success');
      } else {
        await addFavorite(homeUserId, speciesId);
        homeFavoriteIds.add(speciesId);
        showToast('Saved to your favorite species.', 'success');
      }
      updateBotdFavoriteButton();
    } catch (err) {
      showToast(err.message || 'Unable to update favorites.', 'error');
    } finally {
      btn.disabled = false;
    }
  });
}

function syncFeaturedFavoriteButtons() {
  const grid = document.getElementById('featured-birds-grid');
  if (!grid) return;
  grid.querySelectorAll('[data-favorite-toggle]').forEach((btn) => {
    const speciesId = btn.getAttribute('data-favorite-toggle');
    const isFav = homeFavoriteIds.has(speciesId);
    const card = btn.closest('.bird-card');
    const birdName = card?.querySelector('.bird-card__title')?.textContent?.trim() || 'species';
    btn.classList.toggle('is-favorited', isFav);
    btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
    btn.setAttribute(
      'aria-label',
      isFav ? `Remove ${birdName} from favorite species` : `Save ${birdName} to favorite species`
    );
    btn.title = isFav ? 'Saved to Favorite Species' : 'Save to Favorite Species';
  });
}

function bindFeaturedFavoriteButtons(grid) {
  grid.querySelectorAll('[data-favorite-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!homeUserId) {
        showToast('Please sign in to save favorite species.', 'info');
        return;
      }
      const speciesId = btn.getAttribute('data-favorite-toggle');
      const isFav = homeFavoriteIds.has(speciesId);
      btn.disabled = true;
      try {
        if (isFav) {
          await removeFavorite(homeUserId, speciesId);
          homeFavoriteIds.delete(speciesId);
          showToast('Removed from your favorite species.', 'success');
        } else {
          await addFavorite(homeUserId, speciesId);
          homeFavoriteIds.add(speciesId);
          showToast('Your favorite species has been saved.', 'success');
        }
        syncFeaturedFavoriteButtons();
        updateBotdFavoriteButton();
      } catch (err) {
        showToast(err.message || 'Unable to update favorites.', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });
}

async function refreshHomeFavorites() {
  if (!homeUserId) return;
  homeFavoriteIds = await fetchFavoriteSpeciesIds(homeUserId);
  updateBotdFavoriteButton();
  syncFeaturedFavoriteButtons();
}

async function loadHomePage() {
  const { authContext } = await initPublicPage({ pageKey: 'home' });
  initHeroEagleExperience();
  bindRecordSightingsButton(authContext?.user || null);
  bindBotdFavoriteButton();

  homeUserId = authContext?.user?.id || null;

  const [speciesRes, conservationRes, favoriteIds] = await Promise.all([
    fetchPublishedSpecies(),
    fetchConservationResources(),
    homeUserId ? fetchFavoriteSpeciesIds(homeUserId) : Promise.resolve(new Set()),
  ]);

  homeFavoriteIds = favoriteIds;
  renderBirdOfTheDay(speciesRes);
  renderFeaturedSpecies(speciesRes, { isAuthenticated: Boolean(homeUserId), favoriteIds: homeFavoriteIds });
  renderConservationHighlights(conservationRes);
  observeRevealElements(document);

  subscribeFavoriteUpdates(() => {
    refreshHomeFavorites();
  });
}

function renderBirdOfTheDay({ data, error }) {
  const host = document.getElementById('bird-of-the-day-container');
  if (!host) return;

  if (error) {
    currentBotdPick = null;
    updateBotdFavoriteButton();
    host.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-state__title">Bird of the Day Unavailable</h3>
        <p class="empty-state__desc">${escapeHtml(error)}</p>
      </div>
    `;
    return;
  }

  const pick = selectBirdOfTheDay(data, new Date());
  if (!pick) {
    currentBotdPick = null;
    updateBotdFavoriteButton();
    host.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-state__title">No Published Species Available Yet</h3>
        <p class="empty-state__desc">Published bird species records in Supabase will appear here automatically once added.</p>
      </div>
    `;
    return;
  }

  currentBotdPick = pick;
  updateBotdFavoriteButton();

  const imgUrl = pick.image_path ? getBirdImageUrl(pick.image_path) : '';
  const detailUrl = `/src/pages/species-detail/species-detail.html?id=${encodeURIComponent(pick.id)}`;

  host.innerHTML = `
    <article class="botd-card">
      <div class="botd-card__media">
        ${renderImageWithFallback({
          src: imgUrl,
          alt: pick.image_alt || `${pick.common_name} photograph`,
          caption: pick.common_name,
          eager: true,
        })}
      </div>
      <div class="botd-card__body">
        ${renderStatusLabel(pick.conservation_status)}
        <h3 class="botd-card__title">${escapeHtml(pick.common_name)}</h3>
        ${pick.scientific_name ? `<p class="scientific-name">${escapeHtml(pick.scientific_name)}</p>` : ''}
        ${pick.description ? `<p class="prose" style="color:var(--muted); margin-top:4px;">${escapeHtml(pick.description)}</p>` : ''}
        <div style="margin-top:14px;">
          <a href="${detailUrl}" class="btn btn-primary">View Species Profile</a>
        </div>
      </div>
    </article>
  `;
  attachImageErrorHandlers(host);
}

function renderFeaturedSpecies({ data, error }, { isAuthenticated, favoriteIds }) {
  const grid = document.getElementById('featured-birds-grid');
  if (!grid) return;

  if (error) {
    grid.className = '';
    grid.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-state__title">Unable to Load Species</h3>
        <p class="empty-state__desc">${escapeHtml(error)}</p>
      </div>
    `;
    return;
  }

  const sample = (data || []).slice(0, 3);
  if (sample.length === 0) {
    grid.className = '';
    grid.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-state__title">Species Archive Is Currently Empty</h3>
        <p class="empty-state__desc">Once bird species are published in the Supabase database, featured species cards will load here.</p>
      </div>
    `;
    return;
  }

  grid.className = 'species-grid';
  grid.innerHTML = sample
    .map((sp) =>
      renderBirdCard(sp, {
        isAuthenticated,
        isFavorited: favoriteIds.has(sp.id),
        showFavoriteBtn: true,
      })
    )
    .join('');
  attachImageErrorHandlers(grid);
  bindFeaturedFavoriteButtons(grid);
}

function renderConservationHighlights({ data, error }) {
  const list = document.getElementById('home-conservation-list');
  if (!list) return;

  if (error || !data || data.length === 0) {
    list.innerHTML = `
      <p class="form-hint">
        ${escapeHtml(error || 'Published conservation resources from Supabase will be highlighted here.')}
      </p>
    `;
    return;
  }

  list.innerHTML = data
    .slice(0, 3)
    .map(
      (item) => `
      <div class="home-resource-item">
        <div class="home-resource-item__title">${escapeHtml(item.title)}</div>
        <div class="home-resource-item__meta">${escapeHtml(item.category || 'Conservation')} ${item.summary ? `· ${escapeHtml(item.summary)}` : ''}</div>
      </div>
    `
    )
    .join('');
}

loadHomePage();
