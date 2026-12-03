import { escapeHtml } from '../utils/pure-logic.js';

let regionEl = null;

function ensureRegion() {
  if (regionEl && document.body.contains(regionEl)) return regionEl;
  regionEl = document.createElement('div');
  regionEl.className = 'toast-region';
  regionEl.setAttribute('aria-live', 'polite');
  regionEl.setAttribute('aria-atomic', 'true');
  document.body.appendChild(regionEl);
  return regionEl;
}

export function showToast(message, type = 'info', durationMs = 4200) {
  const container = ensureRegion();
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    <span>${escapeHtml(message)}</span>
    <button type="button" class="btn btn-sm btn-ghost" aria-label="Dismiss notification">Close</button>
  `;

  const closeBtn = toast.querySelector('button');
  const dismiss = () => {
    if (toast.parentNode) toast.remove();
  };
  closeBtn.addEventListener('click', dismiss);
  container.appendChild(toast);

  if (durationMs > 0) {
    window.setTimeout(dismiss, durationMs);
  }
}
