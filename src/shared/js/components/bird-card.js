import { buildSpeciesDetailUrl, escapeHtml } from '../utils/pure-logic.js';
import { getBirdImageUrl } from '../services/species-service.js';
import { renderStatusLabel } from './status-badge.js';
import { renderImageWithFallback } from './image-loader.js';

export const BIRD_ICON_SVG = `
  <span class="bird-fav-icon" aria-hidden="true"></span>
`;

export function renderBirdCard(species, options = {}) {
  const {
    isFavorited = false,
    showFavoriteBtn = true,
    reveal = false,
    revealDelay = 0,
    returnUrl = '',
  } = options;

  const imgUrl = species.image_path ? getBirdImageUrl(species.image_path) : '';
  const alt = species.image_alt || `${species.common_name} (${species.scientific_name || 'Philippine bird'})`;
  const detailUrl = buildSpeciesDetailUrl(species.id, returnUrl);
  const safeName = escapeHtml(species.common_name || 'species');

  const favButtonHtml = showFavoriteBtn
    ? `<button
         type="button"
         class="bird-fav-btn bird-fav-btn--icon-only${isFavorited ? ' is-favorited' : ''}"
         data-favorite-toggle="${escapeHtml(species.id)}"
         aria-pressed="${isFavorited ? 'true' : 'false'}"
         aria-label="${isFavorited ? `Remove ${safeName} from favorite species` : `Save ${safeName} to favorite species`}"
         title="${isFavorited ? 'Saved to Favorite Species' : 'Save to Favorite Species'}"
       >
         ${BIRD_ICON_SVG}
       </button>`
    : '';

  const delayAttr = reveal && Number(revealDelay) > 0
    ? ` data-reveal-delay="${Math.min(3, Math.max(1, Number(revealDelay)))}"`
    : '';
  const revealAttr = reveal ? ` data-reveal${delayAttr}` : '';

  return `
    <article class="bird-card" data-species-id="${escapeHtml(species.id)}"${revealAttr}>
      <a href="${detailUrl}" class="bird-card__media" aria-label="View profile for ${escapeHtml(species.common_name)}">
        ${renderImageWithFallback({
          src: imgUrl,
          alt,
          caption: species.common_name || 'Species photograph unavailable',
        })}
      </a>
      <div class="bird-card__body">
        <h3 class="bird-card__title">${escapeHtml(species.common_name || 'Unnamed Species')}</h3>
        ${
          species.scientific_name
            ? `<p class="bird-card__sci">${escapeHtml(species.scientific_name)}</p>`
            : ''
        }
        ${renderStatusLabel(species.conservation_status)}
        ${
          species.description
            ? `<p class="bird-card__desc">${escapeHtml(species.description)}</p>`
            : ''
        }
        <div class="bird-card__footer">
          <a href="${detailUrl}" class="btn btn-sm btn-secondary">View Details</a>
          ${favButtonHtml}
        </div>
      </div>
    </article>
  `;
}
