export const BRAND_EMBLEM_LIGHT_SRC = '/assets/brand/bantay-ibon-emblem-light.png';
export const BRAND_EMBLEM_DARK_SRC = '/assets/brand/bantay-ibon-emblem-dark.png';

export function renderBrandMark({ onDark = false, className = 'site-brand__mark' } = {}) {
  if (onDark) {
    return `
      <span class="${className}" aria-hidden="true">
        <img
          src="${BRAND_EMBLEM_DARK_SRC}"
          alt=""
          class="site-brand__img"
          decoding="async"
        />
      </span>
    `;
  }

  return `
    <span class="${className}" aria-hidden="true">
      <img
        src="${BRAND_EMBLEM_LIGHT_SRC}"
        alt=""
        class="site-brand__img site-brand__img--light"
        decoding="async"
      />
      <img
        src="${BRAND_EMBLEM_DARK_SRC}"
        alt=""
        class="site-brand__img site-brand__img--dark"
        decoding="async"
      />
    </span>
  `;
}
