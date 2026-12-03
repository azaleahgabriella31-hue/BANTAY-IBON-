import { escapeHtml } from '../utils/pure-logic.js';

const FALLBACK_SVG = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <path d="M16 7h.01M3 18l5-5a3 3 0 0 1 4 0l2 2a3 3 0 0 0 4 0l3-3"/>
    <rect x="3" y="5" width="18" height="14" rx="2"/>
  </svg>
`;

export function renderImageWithFallback({
  src,
  alt,
  caption = 'Photograph unavailable',
  className = '',
  eager = false,
}) {
  const cleanAlt = escapeHtml(alt || caption);
  const cleanCaption = escapeHtml(caption);

  if (!src) {
    return `
      <div class="image-fallback ${escapeHtml(className)}" role="img" aria-label="${cleanAlt}">
        ${FALLBACK_SVG}
        <span class="image-fallback__caption">${cleanCaption}</span>
      </div>
    `;
  }

  return `
    <img
      src="${escapeHtml(src)}"
      alt="${cleanAlt}"
      class="${escapeHtml(className)}"
      loading="${eager ? 'eager' : 'lazy'}"
      referrerpolicy="no-referrer"
      data-atlas-img
      data-fallback-caption="${cleanCaption}"
    />
  `;
}

export function attachImageErrorHandlers(root = document) {
  const imgs = root.querySelectorAll('img[data-atlas-img]');
  imgs.forEach((img) => {
    if (img.dataset.bound === '1') return;
    img.dataset.bound = '1';
    img.addEventListener('error', () => {
      const fallback = document.createElement('div');
      fallback.className = 'image-fallback';
      fallback.setAttribute('role', 'img');
      fallback.setAttribute('aria-label', img.alt || 'Bird photograph unavailable');
      fallback.innerHTML = `${FALLBACK_SVG}<span class="image-fallback__caption">${escapeHtml(
        img.dataset.fallbackCaption || 'Photograph unavailable'
      )}</span>`;
      img.replaceWith(fallback);
    });
  });
}
