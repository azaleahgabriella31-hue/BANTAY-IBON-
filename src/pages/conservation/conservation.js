import { initPublicPage } from '../../shared/js/app-init.js';
import {
  escapeHtml,
  hasConservationCardImage,
  sortConservationResourcesByImage,
  validateExternalHttpUrl,
} from '../../shared/js/utils/pure-logic.js';
import { fetchConservationResources } from '../../shared/js/services/conservation-service.js';
import { getBirdImageUrl } from '../../shared/js/services/species-service.js';
import { renderImageWithFallback, attachImageErrorHandlers } from '../../shared/js/components/image-loader.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

let resources = [];
let activeCategory = 'all';

async function initConservationPage() {
  await initPublicPage({ pageKey: 'conservation' });
  const { data, error } = await fetchConservationResources();
  const grid = document.getElementById('conservation-grid');
  const catBar = document.getElementById('conservation-categories');

  if (error) {
    grid.className = '';
    grid.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">Unable to Load Conservation Resources</h2>
        <p class="empty-state__desc">${escapeHtml(error)}</p>
      </div>
    `;
    observeRevealElements(grid);
    return;
  }

  resources = data || [];
  if (resources.length === 0) {
    grid.className = '';
    grid.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">No Conservation Resources Published Yet</h2>
        <p class="empty-state__desc">Educational conservation guides stored in Supabase will appear here once published.</p>
      </div>
    `;
    observeRevealElements(grid);
    return;
  }

  const categories = ['all', ...new Set(resources.map((r) => r.category).filter(Boolean))];
  catBar.innerHTML = categories
    .map(
      (cat) => `
      <button type="button" class="filter-btn ${cat === activeCategory ? 'is-active' : ''}" data-category="${escapeHtml(cat)}">
        ${cat === 'all' ? 'All Categories' : escapeHtml(cat)}
      </button>
    `
    )
    .join('');

  catBar.querySelectorAll('[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.getAttribute('data-category');
      catBar.querySelectorAll('[data-category]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderCards();
    });
  });

  renderCards();
}

function renderCards() {
  const grid = document.getElementById('conservation-grid');
  const filtered = activeCategory === 'all' ? resources : resources.filter((r) => r.category === activeCategory);
  const items = sortConservationResourcesByImage(filtered);

  grid.className = 'cards-grid-2';
  grid.innerHTML = items
    .map((item, idx) => {
      const rawImage = hasConservationCardImage(item)
        ? String(item.image_path ?? item.image_url).trim()
        : '';
      const imgUrl = rawImage ? getBirdImageUrl(rawImage) : '';
      const rawRefUrl = item.external_website_url || item.reference_url || item.external_url || '';
      const urlCheck = validateExternalHttpUrl(rawRefUrl);
      const safeRefUrl = urlCheck.valid && urlCheck.url ? urlCheck.url : 'https://bmb.denr.gov.ph';
      const categoryLabel = item.category || 'Conservation';
      const delayAttr = idx % 2 === 1 ? ' data-reveal-delay="1"' : '';

      return `
        <article class="conservation-card ${imgUrl ? 'conservation-card--has-image' : 'conservation-card--no-image'}" data-reveal${delayAttr}>
          <header class="conservation-card__header">
            <span class="conservation-card__category">${escapeHtml(categoryLabel)}</span>
          </header>

          <div class="conservation-card__body">
            ${
              imgUrl
                ? `<div class="conservation-card__media">${renderImageWithFallback({
                    src: imgUrl,
                    alt: item.title,
                    caption: item.title,
                  })}</div>`
                : ''
            }
            <h2 class="conservation-card__title">${escapeHtml(item.title)}</h2>
            ${
              item.summary
                ? `<div class="conservation-card__callout">${escapeHtml(item.summary)}</div>`
                : ''
            }
            ${
              item.content
                ? `<p class="conservation-card__content">${escapeHtml(item.content)}</p>`
                : ''
            }

            <div class="conservation-card__actions">
              <a href="${escapeHtml(safeRefUrl)}" target="_blank" rel="noopener noreferrer" class="conservation-card__btn">
                <span>Learn More</span>
                <span aria-hidden="true">&nearr;</span>
              </a>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('.conservation-card__media img[data-atlas-img]').forEach((img) => {
    img.dataset.bound = '1';
    img.addEventListener('error', () => {
      const card = img.closest('.conservation-card');
      const media = img.closest('.conservation-card__media');
      if (media) media.remove();
      if (card) {
        card.classList.remove('conservation-card--has-image');
        card.classList.add('conservation-card--no-image');
      }
    });
  });
  attachImageErrorHandlers(grid);
  observeRevealElements(grid);
}

initConservationPage();
