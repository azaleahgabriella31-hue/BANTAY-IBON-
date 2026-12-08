import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml, sanitizeUrl } from '../../shared/js/utils/pure-logic.js';
import { fetchEmergencyContacts } from '../../shared/js/services/contacts-service.js';
import { showToast } from '../../shared/js/components/toast.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

let contacts = [];
let activeRegion = 'all';

async function initContactsPage() {
  await initPublicPage({ pageKey: 'emergency-contacts' });
  const { data, error } = await fetchEmergencyContacts();
  const grid = document.getElementById('contacts-grid');
  const regionBar = document.getElementById('contacts-region-bar');

  if (error) {
    grid.className = '';
    grid.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">Unable to Load Emergency Contacts</h2>
        <p class="empty-state__desc">${escapeHtml(error)}</p>
      </div>
    `;
    observeRevealElements(grid);
    return;
  }

  contacts = data || [];
  if (contacts.length === 0) {
    grid.className = '';
    grid.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">No Emergency Contacts Available</h2>
        <p class="empty-state__desc">Verified wildlife authority contacts stored in Supabase will appear here once published.</p>
      </div>
    `;
    observeRevealElements(grid);
    return;
  }

  const regions = ['all', ...new Set(contacts.map((c) => c.region).filter(Boolean))];
  if (regions.length > 1) {
    regionBar.innerHTML = regions
      .map(
        (reg) => `
        <button type="button" class="filter-btn ${reg === activeRegion ? 'is-active' : ''}" data-region="${escapeHtml(reg)}">
          ${reg === 'all' ? 'All Regions' : escapeHtml(reg)}
        </button>
      `
      )
      .join('');
    regionBar.querySelectorAll('[data-region]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeRegion = btn.getAttribute('data-region');
        regionBar.querySelectorAll('[data-region]').forEach((b) => b.classList.toggle('is-active', b === btn));
        renderContacts();
      });
    });
  }

  renderContacts();
}

function renderContacts() {
  const grid = document.getElementById('contacts-grid');
  const items = activeRegion === 'all' ? contacts : contacts.filter((c) => c.region === activeRegion);

  grid.className = 'cards-grid-2';
  grid.innerHTML = items
    .map((c, idx) => {
      const safeSite = sanitizeUrl(c.website);
      const safeSocial = sanitizeUrl(c.social_media);
      const isVerified = c.is_verified !== false;
      const phoneValue = c.phone || c.phone_number || '';
      const phoneDigits = phoneValue ? String(phoneValue).replace(/[^+\d]/g, '') : '';
      const delayAttr = idx % 2 === 1 ? ' data-reveal-delay="1"' : '';
      return `
        <article class="atlas-panel contact-card" data-reveal${delayAttr}>
          <div class="contact-card-top">
            <div class="meta-line">
              <span class="status-label ${isVerified ? 'status-label--lc' : 'status-label--neutral'}">
                ${isVerified ? '✓ Verified Contact' : 'Informational Resource'}
              </span>
              ${c.region ? `<span class="meta-sep">&middot;</span><span>${escapeHtml(c.region)}</span>` : ''}
            </div>
            <h2 class="contact-card-title">${escapeHtml(c.organization)}</h2>
            ${c.description ? `<p class="contact-card-desc">${escapeHtml(c.description)}</p>` : ''}
          </div>

          <div class="contact-card__details">
            ${
              phoneValue
                ? `<div class="contact-detail-row" data-copy-text="${escapeHtml(phoneValue)}" role="button" tabindex="0" title="Click to copy phone number">
                     <span class="contact-detail-label">Phone:</span>
                     <span class="tabular-nums contact-detail-val">${escapeHtml(phoneValue)}</span>
                   </div>`
                : ''
            }
            ${
              c.email
                ? `<div class="contact-detail-row" data-copy-text="${escapeHtml(c.email)}" role="button" tabindex="0" title="Click to copy email address">
                     <span class="contact-detail-label">Email:</span>
                     <span class="contact-detail-val">${escapeHtml(c.email)}</span>
                   </div>`
                : ''
            }
            ${
              c.address
                ? `<div class="contact-detail-row" data-copy-text="${escapeHtml(c.address)}" role="button" tabindex="0" title="Click to copy physical address">
                     <span class="contact-detail-label">Address:</span>
                     <span class="contact-detail-val">${escapeHtml(c.address)}</span>
                   </div>`
                : ''
            }
          </div>

          <div class="contact-card-divider" aria-hidden="true"></div>

          <div class="contact-card__actions">
            ${phoneDigits ? `<a href="tel:${escapeHtml(phoneDigits)}" class="btn btn-sm btn-primary">Call</a>` : ''}
            ${c.email ? `<a href="mailto:${escapeHtml(c.email)}" class="btn btn-sm btn-secondary">Email</a>` : ''}
            ${safeSite ? `<a href="${escapeHtml(safeSite)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost">Official Website &nearr;</a>` : ''}
            ${safeSocial ? `<a href="${escapeHtml(safeSocial)}" target="_blank" rel="noopener noreferrer" class="btn btn-ghost">Social Media &nearr;</a>` : ''}
          </div>
        </article>
      `;
    })
    .join('');

  // Attach copy listeners
  grid.querySelectorAll('.contact-detail-row').forEach((row) => {
    const handleCopy = async () => {
      const textToCopy = row.getAttribute('data-copy-text');
      if (!textToCopy) return;
      try {
        await navigator.clipboard.writeText(textToCopy);
        row.classList.add('is-copied');
        showToast(`Copied to clipboard: ${textToCopy}`, 'success');
        setTimeout(() => {
          row.classList.remove('is-copied');
        }, 1500);
      } catch {
        showToast('Unable to copy text to clipboard.', 'error');
      }
    };
    row.addEventListener('click', handleCopy);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleCopy();
      }
    });
  });

  observeRevealElements(grid);
}

initContactsPage();
