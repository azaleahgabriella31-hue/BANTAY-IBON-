/* Bidirectional Scroll-Triggered Editorial Reveal Utility (IntersectionObserver + Reduced Motion Safe) */
import {
  evaluateInitialReveal,
  isCompletelyOutsideViewport,
  isNearPageBottom,
} from './pure-logic.js';

const observedElements = new WeakSet();
let revealObserver = null;
let resetObserver = null;
let scrollGuardBound = false;
let scrollRafId = null;

function revealVisibleNearBottom() {
  const vh = window.innerHeight || document.documentElement.clientHeight || 900;
  const sh = document.documentElement.scrollHeight || 0;
  if (!isNearPageBottom({ innerHeight: vh, scrollY: window.scrollY || window.pageYOffset || 0, scrollHeight: sh, threshold: 28 })) {
    return;
  }

  const hidden = document.querySelectorAll('[data-reveal]:not(.is-revealed)');
  hidden.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < vh && rect.bottom > 0) {
      el.classList.add('is-revealed');
    }
  });
}

function bindScrollBottomGuard() {
  if (scrollGuardBound) return;
  scrollGuardBound = true;

  const scheduleCheck = () => {
    if (scrollRafId !== null) return;
    scrollRafId = window.requestAnimationFrame(() => {
      scrollRafId = null;
      revealVisibleNearBottom();
    });
  };

  window.addEventListener('scroll', scheduleCheck, { passive: true });
  window.addEventListener('resize', scheduleCheck, { passive: true });
}

function ensureObservers() {
  if (!revealObserver) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
          }
        });
      },
      {
        threshold: 0,
        rootMargin: '0px 0px -16px 0px',
      }
    );
  }

  if (!resetObserver) {
    resetObserver = new IntersectionObserver(
      (entries) => {
        const vh = window.innerHeight || document.documentElement.clientHeight || 900;
        entries.forEach((entry) => {
          if (!entry.isIntersecting && isCompletelyOutsideViewport(entry.boundingClientRect, vh)) {
            entry.target.classList.remove('is-revealed');
          }
        });
      },
      {
        threshold: 0,
        rootMargin: '0px',
      }
    );
  }
}

export function observeRevealElements(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const targets = Array.from(root.querySelectorAll('[data-reveal]'));
  if (targets.length === 0) return;

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-revealed'));
    return;
  }

  document.documentElement.classList.add('reveal-ready');
  ensureObservers();
  bindScrollBottomGuard();

  const viewportH = window.innerHeight || document.documentElement.clientHeight || 900;
  targets.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (evaluateInitialReveal(rect, viewportH) === 'reveal') {
      el.classList.add('is-revealed');
    } else if (isCompletelyOutsideViewport(rect, viewportH)) {
      el.classList.remove('is-revealed');
    }

    if (!observedElements.has(el)) {
      observedElements.add(el);
      revealObserver.observe(el);
      resetObserver.observe(el);
    }
  });
}

export function initScrollReveal() {
  observeRevealElements(document);
}
