import { escapeHtml, normalizeConservationStatus } from '../utils/pure-logic.js';

export function renderStatusLabel(status) {
  const norm = normalizeConservationStatus(status);
  return `<span class="status-label status-label--${norm.tone}" title="${escapeHtml(norm.description)}">${escapeHtml(norm.label)}</span>`;
}
