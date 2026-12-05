import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml, sanitizeUrl } from '../../shared/js/utils/pure-logic.js';
import { adminListTable, adminSaveTableRow, adminDeleteTableRow } from '../../shared/js/services/admin-service.js';
import { openModal, closeModal } from '../../shared/js/components/modal.js';
import { showToast } from '../../shared/js/components/toast.js';

let laws = [];
let searchTerm = '';

mountAdminShell('laws-management', async (mainEl) => {
  await loadAndRender(mainEl);
});

async function loadAndRender(mainEl) {
  mainEl.innerHTML = '<div class="skeleton-card" style="height:240px;"></div>';
  const { data, error } = await adminListTable('wildlife_laws', 'created_at', true);
  laws = data || [];
  const publishedCount = laws.filter((l) => l.is_published).length;

  mainEl.innerHTML = `
    <header class="admin-header">
      <div class="admin-header__titles">
        <h1>Wildlife Laws Management</h1>
        <p class="admin-header__subtitle">
          Catalog Philippine wildlife statutes, Republic Acts, effective dates, and official legal source links.
        </p>
        <div class="admin-meta-summary tabular-nums">
          <span>${laws.length} total statutes</span>
          <span aria-hidden="true">·</span>
          <span>${publishedCount} published</span>
        </div>
      </div>
      <div class="admin-header__actions">
        <button type="button" id="add-law-btn" class="btn btn-primary btn-sm">+ Add Law</button>
      </div>
    </header>

    ${error ? `<div class="form-error" style="margin-bottom:16px;">${escapeHtml(error)}</div>` : ''}

    <div class="admin-toolbar">
      <div class="admin-toolbar__search">
        <input
          type="search"
          id="laws-search-input"
          class="form-control"
          placeholder="Search statutes by Republic Act number or title..."
          aria-label="Search wildlife laws"
          value="${escapeHtml(searchTerm)}"
        />
      </div>
    </div>

    <div id="laws-table-host"></div>
  `;

  document.getElementById('add-law-btn')?.addEventListener('click', () => openLawModal(null, mainEl));
  document.getElementById('laws-search-input')?.addEventListener('input', (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderTable(mainEl);
  });
  renderTable(mainEl);
}

function renderTable(mainEl) {
  const host = document.getElementById('laws-table-host');
  const filtered = laws.filter((law) => {
    if (!searchTerm) return true;
    const hay = `${law.title || ''} ${law.republic_act_number || ''} ${law.summary || ''}`.toLowerCase();
    return hay.includes(searchTerm);
  });

  if (filtered.length === 0) {
    host.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">${laws.length === 0 ? 'No Wildlife Laws Recorded' : 'No Matching Statutes'}</h2>
        <p class="empty-state__desc">Add Philippine wildlife statutes (such as RA 9147) and official source links to Supabase.</p>
      </div>
    `;
    return;
  }

  host.innerHTML = `
    <div class="table-wrap">
      <table class="atlas-table">
        <thead>
          <tr>
            <th>Statute / Title</th>
            <th>Effective Date</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map(
              (law) => `
            <tr>
              <td>
                ${law.republic_act_number ? `<div class="form-hint" style="font-weight:600; color:var(--adm-emerald-ink);">${escapeHtml(law.republic_act_number)}</div>` : ''}
                <div style="font-weight:600; color:var(--adm-ivory);">${escapeHtml(law.title)}</div>
              </td>
              <td class="tabular-nums">${escapeHtml(law.effective_date || '—')}</td>
              <td>
                <span class="status-label ${law.is_published ? 'status-label--lc' : 'status-label--neutral'}">
                  ${law.is_published ? 'Published' : 'Draft'}
                </span>
              </td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-sm btn-ghost" data-edit-law="${escapeHtml(law.id)}" aria-label="Edit ${escapeHtml(law.title)}">Edit</button>
                  <button type="button" class="btn btn-sm btn-secondary" data-pub-law="${escapeHtml(law.id)}" aria-label="${law.is_published ? 'Unpublish' : 'Publish'} ${escapeHtml(law.title)}">
                    ${law.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button type="button" class="btn btn-sm btn-danger" data-del-law="${escapeHtml(law.id)}" aria-label="Delete ${escapeHtml(law.title)}">Delete</button>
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

  host.querySelectorAll('[data-edit-law]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = laws.find((r) => r.id === btn.getAttribute('data-edit-law'));
      if (item) openLawModal(item, mainEl);
    });
  });

  host.querySelectorAll('[data-pub-law]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = laws.find((r) => r.id === btn.getAttribute('data-pub-law'));
      if (!item) return;
      btn.disabled = true;
      try {
        await adminSaveTableRow('wildlife_laws', item.id, { is_published: !item.is_published });
        showToast(item.is_published ? 'Law unpublished.' : 'Law published.', 'success');
        await loadAndRender(mainEl);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
      }
    });
  });

  host.querySelectorAll('[data-del-law]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = laws.find((r) => r.id === btn.getAttribute('data-del-law'));
      if (!item) return;
      openModal({
        title: 'Delete Wildlife Law',
        bodyHtml: `
          <p>Delete <strong>${escapeHtml(item.title)}</strong> from Supabase?</p>
          <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px;">
            <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
            <button type="button" id="confirm-del-law" class="btn btn-danger">Delete</button>
          </div>
        `,
      });
      document.getElementById('confirm-del-law')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        try {
          await adminDeleteTableRow('wildlife_laws', item.id);
          closeModal();
          showToast('Wildlife law deleted.', 'success');
          await loadAndRender(mainEl);
        } catch (err) {
          showToast(err.message, 'error');
          e.currentTarget.disabled = false;
        }
      });
    });
  });
}

function openLawModal(existing, mainEl) {
  openModal({
    title: existing ? 'Edit Wildlife Law' : 'Add Wildlife Law',
    bodyHtml: `
      <form id="law-crud-form" class="law-form-grid">
        <div class="form-group law-form-full">
          <label class="form-label" for="law-title">Law Title *</label>
          <input id="law-title" class="form-control" required value="${escapeHtml(existing?.title || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="law-ra">Republic Act / Reference Number</label>
          <input id="law-ra" class="form-control" placeholder="e.g., Republic Act No. 9147" value="${escapeHtml(existing?.republic_act_number || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="law-date">Effective Date</label>
          <input id="law-date" class="form-control" placeholder="e.g., July 30, 2001" value="${escapeHtml(existing?.effective_date || '')}" />
        </div>
        <div class="form-group law-form-full">
          <label class="form-label" for="law-url">Official Source URL</label>
          <input id="law-url" type="url" class="form-control" placeholder="https://..." value="${escapeHtml(existing?.source_url || '')}" />
        </div>
        <div class="form-group law-form-full">
          <label class="form-label" for="law-summary">Summary</label>
          <textarea id="law-summary" class="form-control" style="min-height:76px;">${escapeHtml(existing?.summary || '')}</textarea>
        </div>
        <div class="form-group law-form-full">
          <label class="form-label" for="law-full">Full Text / Statutory Notes</label>
          <textarea id="law-full" class="form-control">${escapeHtml(existing?.content || existing?.full_text || '')}</textarea>
        </div>

        <div class="form-group law-form-full">
          <div class="admin-toggle-card">
            <div class="admin-toggle-card__meta">
              <strong>Published Status</strong>
              <span>When published, this wildlife statute is visible on the public Bantay Ibon website.</span>
            </div>
            <label class="admin-switch">
              <input type="checkbox" id="law-pub" ${existing?.is_published !== false ? 'checked' : ''} />
              <span class="admin-switch__slider"></span>
            </label>
          </div>
        </div>

        <div id="law-err" class="form-error law-form-full" style="display:none;"></div>

        <div class="law-form-full" style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
          <button type="submit" id="law-save" class="btn btn-primary">${existing ? 'Save Changes' : 'Create Law'}</button>
        </div>
      </form>
    `,
  });

  document.getElementById('law-crud-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('law-err');
    const saveBtn = document.getElementById('law-save');
    errEl.style.display = 'none';

    const sourceUrl = document.getElementById('law-url').value.trim();
    if (sourceUrl && !sanitizeUrl(sourceUrl)) {
      errEl.textContent = 'Official Source URL must be a valid http:// or https:// link.';
      errEl.style.display = 'block';
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      await adminSaveTableRow('wildlife_laws', existing?.id || null, {
        title: document.getElementById('law-title').value.trim(),
        republic_act_number: document.getElementById('law-ra').value.trim() || null,
        effective_date: document.getElementById('law-date').value.trim() || null,
        source_url: sourceUrl || null,
        summary: document.getElementById('law-summary').value.trim() || null,
        content: document.getElementById('law-full').value.trim() || null,
        is_published: document.getElementById('law-pub').checked,
      });
      closeModal();
      showToast(existing ? 'Wildlife law updated.' : 'Wildlife law added.', 'success');
      await loadAndRender(mainEl);
    } catch (err) {
      errEl.textContent = err.message || 'Unable to save wildlife law.';
      errEl.style.display = 'block';
      saveBtn.disabled = false;
      saveBtn.textContent = existing ? 'Save Changes' : 'Create Law';
    }
  });
}
