import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml, resolveExploreBackUrl, sanitizeUrl } from '../../shared/js/utils/pure-logic.js';
import { fetchSpeciesById, getBirdImageUrl } from '../../shared/js/services/species-service.js';
import { addFavorite, fetchFavoriteSpeciesIds, removeFavorite, subscribeFavoriteUpdates } from '../../shared/js/services/favorites-service.js';
import { renderStatusLabel } from '../../shared/js/components/status-badge.js';
import { renderImageWithFallback, attachImageErrorHandlers } from '../../shared/js/components/image-loader.js';
import { showToast } from '../../shared/js/components/toast.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

function renderSectionGroup(heading, cards) {
  if (cards.length === 0) return '';
  return `
    <section class="species-section" aria-label="${escapeHtml(heading)}">
      <div class="species-section__head" data-reveal>
        <h2 class="species-section__label">${escapeHtml(heading)}</h2>
        <span class="species-section__rule" aria-hidden="true"></span>
      </div>
      <div class="species-facts-grid">
        ${cards
          .map(
            (sec, idx) => `
          <article class="species-fact-card" data-reveal${idx % 3 > 0 ? ` data-reveal-delay="${idx % 3}"` : ''}>
            <h3>${escapeHtml(sec.label)}</h3>
            <p>${escapeHtml(sec.value)}</p>
          </article>
        `
          )
          .join('')}
      </div>
    </section>
  `;
}

async function initSpeciesDetail() {
  const params = new URLSearchParams(window.location.search);
  const speciesId = params.get('id');
  const returnParam = params.get('return') || '';
  const EXPLORE_NAV_STORAGE_KEY = 'bantay_ibon_explore_nav';

  let savedExploreUrl = '';
  try {
    const rawSaved = window.sessionStorage.getItem(EXPLORE_NAV_STORAGE_KEY);
    if (rawSaved) {
      const parsedSaved = JSON.parse(rawSaved);
      if (parsedSaved && typeof parsedSaved.url === 'string') {
        savedExploreUrl = parsedSaved.url;
      }
    }
  } catch {
    // ignore storage errors
  }

  const backExploreUrl = resolveExploreBackUrl({
    returnParam,
    referrer: document.referrer || '',
    savedExploreUrl,
  });

  const markExploreScrollRestore = () => {
    try {
      const rawSaved = window.sessionStorage.getItem(EXPLORE_NAV_STORAGE_KEY);
      if (!rawSaved) return;
      const parsedSaved = JSON.parse(rawSaved);
      if (parsedSaved && parsedSaved.url === backExploreUrl) {
        parsedSaved.restoreOnReturn = true;
        window.sessionStorage.setItem(EXPLORE_NAV_STORAGE_KEY, JSON.stringify(parsedSaved));
      }
    } catch {
      // ignore storage errors
    }
  };

  const topBackLink = document.getElementById('back-to-explore-link');
  if (topBackLink) {
    topBackLink.setAttribute('href', backExploreUrl);
    topBackLink.addEventListener('click', markExploreScrollRestore);
  }

  const { data: species, error } = await fetchSpeciesById(speciesId);
  const { authContext, widget } = await initPublicPage({
    pageKey: 'species-detail',
    speciesContext: species || null,
  });

  const root = document.getElementById('species-profile-root');
  if (error || !species) {
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h1 class="empty-state__title">Species Profile Unavailable</h1>
        <p class="empty-state__desc">${escapeHtml(error || 'This species record could not be loaded.')}</p>
        <a href="${escapeHtml(backExploreUrl)}" id="error-back-explore-link" class="btn btn-primary" style="margin-top:8px;">Return to Explore Birds</a>
      </div>
    `;
    document.getElementById('error-back-explore-link')?.addEventListener('click', markExploreScrollRestore);
    observeRevealElements(root);
    return;
  }

  document.title = `${species.common_name} — Bantay Ibon`;
  const userId = authContext?.user?.id || null;
  let isFavorited = false;
  if (userId) {
    const favIds = await fetchFavoriteSpeciesIds(userId);
    isFavorited = favIds.has(species.id);
  }

  const imgUrl = species.image_path ? getBirdImageUrl(species.image_path) : '';
  const safeExternalUrl = sanitizeUrl(species.external_website_url);

  const biologyCards = [
    { label: 'Appearance', value: species.appearance },
    { label: 'Diet', value: species.diet },
    { label: 'Behavior', value: species.behavior },
  ].filter((sec) => Boolean(sec.value && String(sec.value).trim()));

  const conservationCards = [
    { label: 'Habitat', value: species.habitat },
    { label: 'Distribution', value: species.distribution },
    { label: 'Conservation Threats', value: species.threats },
  ].filter((sec) => Boolean(sec.value && String(sec.value).trim()));

  const hasFactSections = biologyCards.length > 0 || conservationCards.length > 0;

  root.innerHTML = `
    <article class="species-hero-card" data-reveal>
      <div class="species-hero">
        <div class="species-hero__meta">
          <div class="species-hero__badge-row">
            ${renderStatusLabel(species.conservation_status)}
          </div>
          <h1 class="species-hero__title">${escapeHtml(species.common_name)}</h1>
          ${species.scientific_name ? `<p class="species-hero__sci">${escapeHtml(species.scientific_name)}</p>` : ''}
          ${
            species.description
              ? `<p class="species-hero__desc">${escapeHtml(species.description)}</p>`
              : '<p class="species-hero__desc is-empty">No overview description has been recorded yet.</p>'
          }

          <div class="species-hero__divider" aria-hidden="true"></div>

          <div class="species-hero__actions">
            <button
              type="button"
              id="profile-favorite-btn"
              class="btn ${isFavorited ? 'btn-primary' : 'btn-secondary'}"
              aria-pressed="${isFavorited ? 'true' : 'false'}"
            >
              <span class="bird-fav-icon" aria-hidden="true"></span>
              <span class="profile-fav-btn__label">${isFavorited ? 'Saved to Favorites' : 'Save to Favorites'}</span>
            </button>
            <button type="button" id="ask-ai-species-btn" class="btn btn-ghost">
              Ask AI About This Bird
            </button>
            ${
              safeExternalUrl
                ? `<a href="${escapeHtml(safeExternalUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost">Learn More &nearr;</a>`
                : ''
            }
          </div>
        </div>

        <div class="species-hero__media">
          ${renderImageWithFallback({
            src: imgUrl,
            alt: species.image_alt || `${species.common_name} (${species.scientific_name || ''})`,
            caption: species.common_name,
            eager: true,
          })}
        </div>
      </div>
    </article>

    ${
      hasFactSections
        ? `${renderSectionGroup('Biology & Ecology', biologyCards)}
           ${renderSectionGroup('Geography & Conservation', conservationCards)}`
        : `<div class="empty-state" data-reveal style="margin-top:28px;">
            <h2 class="empty-state__title">Additional Field Notes Unavailable</h2>
            <p class="empty-state__desc">Detailed habitat, diet, and behavioral records have not yet been added for this species.</p>
          </div>`
    }
  `;

  attachImageErrorHandlers(root);
  observeRevealElements(root);

  const favBtn = document.getElementById('profile-favorite-btn');
  const syncFavBtnUi = () => {
    if (!favBtn) return;
    const labelEl = favBtn.querySelector('.profile-fav-btn__label');
    if (labelEl) {
      labelEl.textContent = isFavorited ? 'Saved to Favorites' : 'Save to Favorites';
    }
    favBtn.className = `btn ${isFavorited ? 'btn-primary' : 'btn-secondary'}`;
    favBtn.setAttribute('aria-pressed', isFavorited ? 'true' : 'false');
  };

  favBtn?.addEventListener('click', async () => {
    if (!userId) {
      showToast('Please sign in to save favorite bird species.', 'info');
      window.location.href = `/src/pages/login/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      return;
    }
    favBtn.disabled = true;
    try {
      if (isFavorited) {
        await removeFavorite(userId, species.id);
        isFavorited = false;
        syncFavBtnUi();
        showToast('Removed from your favorite species.', 'success');
      } else {
        await addFavorite(userId, species.id);
        isFavorited = true;
        syncFavBtnUi();
        showToast('Your favorite species has been saved.', 'success');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      favBtn.disabled = false;
    }
  });

  subscribeFavoriteUpdates(async () => {
    if (!userId) return;
    const favIds = await fetchFavoriteSpeciesIds(userId);
    isFavorited = favIds.has(species.id);
    syncFavBtnUi();
  });

  document.getElementById('ask-ai-species-btn')?.addEventListener('click', () => {
    widget?.openWithPrompt(
      `Tell me about the ${species.common_name} (${species.scientific_name || ''}) — its unique characteristics, habitat, and conservation threats.`
    );
  });
}

initSpeciesDetail();
