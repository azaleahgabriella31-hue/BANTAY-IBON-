import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml, sanitizeUrl } from '../../shared/js/utils/pure-logic.js';
import { adminListTable, adminSaveTableRow, adminDeleteTableRow } from '../../shared/js/services/admin-service.js';
import { openModal, closeModal } from '../../shared/js/components/modal.js';
import { showToast } from '../../shared/js/components/toast.js';

let contacts = [];
let regionFilter = 'all';
let searchTerm = '';

mountAdminShell('contacts-management', async (mainEl) => {
  await loadAndRender(mainEl);
});

async function loadAndRender(mainEl) {
  mainEl.innerHTML = '<div class="skeleton-card" style="height:240px;"></div>';
  const { data, error } = await adminListTable('emergency_contacts', 'organization', true);
  contacts = data || [];
  const regions = ['all', ...new Set(contacts.map((c) => c.region).filter(Boolean))];
  const verifiedCount = contacts.filter((c) => c.is_verified !== false).length;

  mainEl.innerHTML = `
    <header class="admin-header">
      <div class="admin-header__titles">
        <h1>Emergency Contact Management</h1>
        <p class="admin-header__subtitle">
          Maintain verified DENR regional hotlines, wildlife rescue centers, and conservation reporting channels.
        </p>
        <div class="admin-meta-summary tabular-nums">
          <span>${contacts.length} total contacts</span>
          <span aria-hidden="true">·</span>
          <span>${verifiedCount} verified authorities</span>
        </div>
      </div>
      <div class="admin-header__actions">
        <button type="button" id="add-contact-btn" class="btn btn-primary btn-sm">+ Add Contact</button>
      </div>
    </header>

    ${error ? `<div class="form-error" style="margin-bottom:16px;">${escapeHtml(error)}</div>` : ''}

    <div class="admin-toolbar">
      <div class="admin-toolbar__search">
        <input
          type="search"
          id="contacts-search"
          class="form-control"
          placeholder="Search organization, phone, or email..."
          aria-label="Search emergency contacts"
          value="${escapeHtml(searchTerm)}"
        />
      </div>
      <select id="contacts-region" class="form-control" style="width:auto; min-width:190px;" aria-label="Filter by region">
        ${regions
          .map(
            (reg) => `<option value="${escapeHtml(reg)}" ${regionFilter === reg ? 'selected' : ''}>${reg === 'all' ? 'All Regions' : escapeHtml(reg)}</option>`
          )
          .join('')}
      </select>
    </div>

    <div id="contacts-table-host"></div>
  `;

  document.getElementById('add-contact-btn')?.addEventListener('click', () => openContactModal(null, mainEl));
  document.getElementById('contacts-search')?.addEventListener('input', (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderTable(mainEl);
  });
  document.getElementById('contacts-region')?.addEventListener('change', (e) => {
    regionFilter = e.target.value;
    renderTable(mainEl);
  });

  renderTable(mainEl);
}

function renderTable(mainEl) {
  const host = document.getElementById('contacts-table-host');
  const filtered = contacts.filter((c) => {
    if (regionFilter !== 'all' && c.region !== regionFilter) return false;
    if (searchTerm) {
      const hay = `${c.organization || ''} ${c.phone || ''} ${c.email || ''} ${c.region || ''}`.toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    host.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">No Emergency Contacts Found</h2>
        <p class="empty-state__desc">Add verified DENR, rescue center, or wildlife hotline contacts to Supabase.</p>
      </div>
    `;
    return;
  }

  host.innerHTML = `
    <div class="table-wrap">
      <table class="atlas-table">
        <thead>
          <tr>
            <th>Organization</th>
            <th>Region</th>
            <th>Contact Details</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map(
              (c) => `
            <tr>
              <td>
                <div style="font-weight:600; color:var(--adm-ivory);">${escapeHtml(c.organization)}</div>
                <span class="form-hint">${c.is_verified !== false ? 'Verified authority' : 'Informational'}</span>
              </td>
              <td>${escapeHtml(c.region || 'National')}</td>
              <td>
                ${c.phone ? `<div class="tabular-nums" style="color:var(--adm-ivory);">${escapeHtml(c.phone)}</div>` : ''}
                ${c.email ? `<div class="form-hint">${escapeHtml(c.email)}</div>` : ''}
              </td>
              <td>
                <span class="status-label ${c.is_published ? 'status-label--lc' : 'status-label--neutral'}">
                  ${c.is_published ? 'Published' : 'Draft'}
                </span>
              </td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-sm btn-ghost" data-edit-contact="${escapeHtml(c.id)}" aria-label="Edit ${escapeHtml(c.organization)}">Edit</button>
                  <button type="button" class="btn btn-sm btn-secondary" data-pub-contact="${escapeHtml(c.id)}" aria-label="${c.is_published ? 'Unpublish' : 'Publish'} ${escapeHtml(c.organization)}">
                    ${c.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button type="button" class="btn btn-sm btn-danger" data-del-contact="${escapeHtml(c.id)}" aria-label="Delete ${escapeHtml(c.organization)}">Delete</button>
                </div>
              </td>
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  host.querySelectorAll('[data-edit-contact]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = contacts.find((r) => r.id === btn.getAttribute('data-edit-contact'));
      if (c) openContactModal(c, mainEl);
    });
  });

  host.querySelectorAll('[data-pub-contact]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const c = contacts.find((r) => r.id === btn.getAttribute('data-pub-contact'));
      if (!c) return;
      btn.disabled = true;
      try {
        await adminSaveTableRow('emergency_contacts', c.id, { is_published: !c.is_published });
        showToast(c.is_published ? 'Contact unpublished.' : 'Contact published.', 'success');
        await loadAndRender(mainEl);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
      }
    });
  });

  host.querySelectorAll('[data-del-contact]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = contacts.find((r) => r.id === btn.getAttribute('data-del-contact'));
      if (!c) return;
      openModal({
        title: 'Delete Emergency Contact',
        bodyHtml: `
          <p>Remove <strong>${escapeHtml(c.organization)}</strong> from Supabase?</p>
          <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px;">
            <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
            <button type="button" id="confirm-del-contact" class="btn btn-danger">Delete</button>
          </div>
        `,
      });
      document.getElementById('confirm-del-contact')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        try {
          await adminDeleteTableRow('emergency_contacts', c.id);
          closeModal();
          showToast('Emergency contact deleted.', 'success');
          await loadAndRender(mainEl);
        } catch (err) {
          showToast(err.message, 'error');
          e.currentTarget.disabled = false;
        }
      });
    });
  });
}

function openContactModal(existing, mainEl) {
  openModal({
    title: existing ? 'Edit Emergency Contact' : 'Add Emergency Contact',
    bodyHtml: `
      <form id="contact-crud-form" class="contact-form-grid">
        <div class="form-group contact-form-full">
          <label class="form-label" for="ct-org">Organization Name *</label>
          <input id="ct-org" class="form-control" required value="${escapeHtml(existing?.organization || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="ct-region">Region</label>
          <input id="ct-region" class="form-control" placeholder="e.g., NCR, Mindanao, National" value="${escapeHtml(existing?.region || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="ct-phone">Phone / Hotline</label>
          <input id="ct-phone" class="form-control" value="${escapeHtml(existing?.phone || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="ct-email">Email</label>
          <input id="ct-email" type="email" class="form-control" value="${escapeHtml(existing?.email || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="ct-website">Official Website URL</label>
          <input id="ct-website" type="url" class="form-control" placeholder="https://..." value="${escapeHtml(existing?.website || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="ct-social">Social Media External Link</label>
          <input id="ct-social" type="url" class="form-control" placeholder="https://facebook.com/..." value="${escapeHtml(existing?.social_media || '')}" />
        </div>
        <div class="form-group contact-form-full">
          <label class="form-label" for="ct-address">Address</label>
          <input id="ct-address" class="form-control" value="${escapeHtml(existing?.address || '')}" />
        </div>
        <div class="form-group contact-form-full">
          <label class="form-label" for="ct-desc">Description &amp; Reporting Guidance</label>
          <textarea id="ct-desc" class="form-control">${escapeHtml(existing?.description || '')}</textarea>
        </div>

        <div class="form-group contact-form-full">
          <div class="admin-toggle-card">
            <div class="admin-toggle-card__meta">
              <strong>Verified Authority</strong>
              <span>Mark this organization as a verified official wildlife authority or rescue center.</span>
            </div>
            <label class="admin-switch">
              <input type="checkbox" id="ct-verified" ${existing?.is_verified !== false ? 'checked' : ''} />
              <span class="admin-switch__slider"></span>
            </label>
          </div>
        </div>

        <div class="form-group contact-form-full">
          <div class="admin-toggle-card">
            <div class="admin-toggle-card__meta">
              <strong>Published Status</strong>
              <span>When published, this emergency contact appears on the public directory.</span>
            </div>
            <label class="admin-switch">
              <input type="checkbox" id="ct-pub" ${existing?.is_published !== false ? 'checked' : ''} />
              <span class="admin-switch__slider"></span>
            </label>
          </div>
        </div>

        <div id="ct-err" class="form-error contact-form-full" style="display:none;"></div>

        <div class="contact-form-full" style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
          <button type="submit" id="ct-save" class="btn btn-primary">${existing ? 'Save Changes' : 'Create Contact'}</button>
        </div>
      </form>
    `,
  });

  document.getElementById('contact-crud-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('ct-err');
    const saveBtn = document.getElementById('ct-save');
    errEl.style.display = 'none';

    const phone = document.getElementById('ct-phone').value.trim();
    const email = document.getElementById('ct-email').value.trim();
    const website = document.getElementById('ct-website').value.trim();
    const socialMedia = document.getElementById('ct-social').value.trim();

    if (!phone && !email && !website && !socialMedia) {
      errEl.textContent = 'Provide at least one contact method (phone number, email, official website, or social media link).';
      errEl.style.display = 'block';
      return;
    }
    if (website && !sanitizeUrl(website)) {
      errEl.textContent = 'Official Website URL must begin with http:// or https://.';
      errEl.style.display = 'block';
      return;
    }
    if (socialMedia && !sanitizeUrl(socialMedia)) {
      errEl.textContent = 'Social Media URL must begin with http:// or https://.';
      errEl.style.display = 'block';
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      await adminSaveTableRow('emergency_contacts', existing?.id || null, {
        organization: document.getElementById('ct-org').value.trim(),
        region: document.getElementById('ct-region').value.trim() || null,
        phone: phone || null,
        email: email || null,
        website: website || null,
        social_media: socialMedia || null,
        address: document.getElementById('ct-address').value.trim() || null,
        description: document.getElementById('ct-desc').value.trim() || null,
        is_verified: document.getElementById('ct-verified').checked,
        is_published: document.getElementById('ct-pub').checked,
      });
      closeModal();
      showToast(existing ? 'Emergency contact updated.' : 'Emergency contact added.', 'success');
      await loadAndRender(mainEl);
    } catch (err) {
      errEl.textContent = err.message || 'Unable to save contact.';
      errEl.style.display = 'block';
      saveBtn.disabled = false;
      saveBtn.textContent = existing ? 'Save Changes' : 'Create Contact';
    }
  });
}
