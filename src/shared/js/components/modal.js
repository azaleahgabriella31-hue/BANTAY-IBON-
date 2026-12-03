import { escapeHtml } from '../utils/pure-logic.js';

let activeBackdrop = null;
let previousFocus = null;
let activeCleanup = null;

export function closeModal() {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  if (activeBackdrop) {
    activeBackdrop.remove();
    activeBackdrop = null;
  }
  if (previousFocus && typeof previousFocus.focus === 'function' && previousFocus.isConnected) {
    previousFocus.focus();
  }
  previousFocus = null;
}

export function openModal({ title, bodyHtml, onClose }) {
  closeModal();
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const titleId = `atlas-modal-title-${Date.now()}`;
  const backdrop = document.createElement('div');
  backdrop.className = 'atlas-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', titleId);
  backdrop.innerHTML = `
    <div class="atlas-modal" tabindex="-1">
      <div class="atlas-modal__header">
        <h3 class="font-serif" id="${titleId}">${escapeHtml(title)}</h3>
        <button type="button" class="btn btn-sm btn-ghost" data-modal-close aria-label="Close dialog">Close</button>
      </div>
      <div class="atlas-modal__body">${bodyHtml}</div>
    </div>
  `;

  const getFocusable = () =>
    Array.from(
      backdrop.querySelectorAll(
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);

  const handleClose = () => {
    closeModal();
    onClose?.();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      handleClose();
      return;
    }
    if (e.key === 'Tab') {
      const focusables = getFocusable();
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop || e.target.closest('[data-modal-close]')) {
      handleClose();
    }
  });
  document.addEventListener('keydown', onKeyDown);
  activeCleanup = () => document.removeEventListener('keydown', onKeyDown);

  document.body.appendChild(backdrop);
  activeBackdrop = backdrop;

  const focusables = getFocusable();
  const initialTarget = focusables.find((el) => !el.hasAttribute('data-modal-close')) || focusables[0] || backdrop.querySelector('.atlas-modal');
  window.requestAnimationFrame(() => initialTarget?.focus());

  return backdrop;
}
