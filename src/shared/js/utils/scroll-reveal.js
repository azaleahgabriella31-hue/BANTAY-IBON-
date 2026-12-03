/* Scroll-Triggered Editorial Reveal Utility (IntersectionObserver + Reduced Motion Safe) */

export function observeRevealElements(root = document) {
  const targets = Array.from(root.querySelectorAll('[data-reveal]:not(.is-revealed)'));
  if (targets.length === 0) return;

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-revealed'));
    return;
  }

  document.documentElement.classList.add('reveal-ready');

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.08,
      rootMargin: '0px 0px -32px 0px',
    }
  );

  const viewportH = window.innerHeight || 900;
  targets.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < viewportH * 0.94) {
      el.classList.add('is-revealed');
    } else {
      observer.observe(el);
    }
  });
}

export function initScrollReveal() {
  observeRevealElements(document);
}
