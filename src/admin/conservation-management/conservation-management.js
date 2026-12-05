import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml, validateExternalHttpUrl } from '../../shared/js/utils/pure-logic.js';
import {
  adminListTable,
  adminSaveTableRow,
  adminDeleteTableRow,
  adminUploadSpeciesImage,
  adminRemoveSpeciesImage,
} from '../../shared/js/services/admin-service.js';
import { getBirdImageUrl } from '../../shared/js/services/species-service.js';
import { openModal, closeModal } from '../../shared/js/components/modal.js';
import { showToast } from '../../shared/js/components/toast.js';
import { renderFileUploadControl, bindFileUploadControl } from '../../shared/js/components/file-upload.js';

let rows = [];
let categoryFilter = 'all';
let searchTerm = '';

mountAdminShell('conservation-management', async (mainEl) => {
  await loadAndRender(mainEl);
});

async function loadAndRender(mainEl) {
  mainEl.innerHTML = '<div class="skeleton-card" style="height:240px;"></div>';
  const { data, error } = await adminListTable('conservation_resources', 'sort_order', true);
  rows = data || [];

  const categories = ['all', ...new Set(rows.map((r) => r.category).filter(Boolean))];
  const publishedCount = rows.filter((r) => r.is_published).length;

  mainEl.innerHTML = `
    <header class="admin-header">
      <div class="admin-header__titles">
        <h1>Conservation Resource Management</h1>
        <p class="admin-header__subtitle">
          Maintain habitat restoration guides, ecological briefings, and verified external conservation references.
        </p>
        <div class="admin-meta-summary tabular-nums">
          <span>${rows.length} total resources</span>
          <span aria-hidden="true">·</span>
          <span>${publishedCount} published</span>
          <span aria-hidden="true">·</span>
          <span>${Math.max(0, categories.length - 1)} categor${categories.length - 1 === 1 ? 'y' : 'ies'}</span>
        </div>
      </div>
      <div class="admin-header__actions">
        <button type="button" id="add-cons-btn" class="btn btn-primary btn-sm">+ Add Resource</button>
      </div>
    </header>

    ${error ? `<div class="form-error" style="margin-bottom:16px;">${escapeHtml(error)}</div>` : ''}

    <div class="admin-toolbar">
      <div class="admin-toolbar__search">
        <input
          type="search"
          id="cons-search-input"
          class="form-control"
          placeholder="Search conservation guides by title or summary..."
          aria-label="Search conservation resources"
          value="${escapeHtml(searchTerm)}"
        />
      </div>
      <select id="cons-cat-filter" class="form-control" style="width:auto; min-width:210px;" aria-label="Filter by category">
        ${categories
          .map(
            (cat) => `<option value="${escapeHtml(cat)}" ${categoryFilter === cat ? 'selected' : ''}>${cat === 'all' ? 'All Categories' : escapeHtml(cat)}</option>`
          )
          .join('')}
      </select>
    </div>

    <div id="cons-table-host"></div>
  `;

  document.getElementById('add-cons-btn')?.addEventListener('click', () => openResourceModal(null, mainEl));
  document.getElementById('cons-search-input')?.addEventListener('input', (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderTable(mainEl);
  });
  document.getElementById('cons-cat-filter')?.addEventListener('change', (e) => {
    categoryFilter = e.target.value;
    renderTable(mainEl);
  });

  renderTable(mainEl);
}

function renderTable(mainEl) {
  const host = document.getElementById('cons-table-host');
  const filtered = rows.filter((r) => {
    if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
    if (searchTerm) {
      const hay = `${r.title || ''} ${r.summary || ''} ${r.category || ''}`.toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    host.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">No Conservation Resources Found</h2>
        <p class="empty-state__desc">Add habitat protection guides and awareness articles to Supabase.</p>
      </div>
    `;
    return;
  }

  host.innerHTML = `
    <div class="table-wrap">
      <table class="atlas-table">
        <thead>
          <tr>
            <th>Category &amp; Order</th>
            <th>Title &amp; Summary</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map(
              (r) => `
            <tr>
              <td>
                <div style="font-weight:600; color:var(--adm-ivory);">${escapeHtml(r.category || 'General')}</div>
                <div class="form-hint tabular-nums">Order ${escapeHtml(String(r.sort_order ?? 1))}</div>
              </td>
              <td>
                <div style="font-weight:600; color:var(--adm-ivory);">${escapeHtml(r.title)}</div>
                ${r.summary ? `<div class="form-hint">${escapeHtml(r.summary.slice(0, 110))}</div>` : ''}
              </td>
              <td>
                <span class="status-label ${r.is_published ? 'status-label--lc' : 'status-label--neutral'}">
                  ${r.is_published ? 'Published' : 'Draft'}
                </span>
              </td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-sm btn-ghost" data-edit-cons="${escapeHtml(r.id)}" aria-label="Edit ${escapeHtml(r.title)}">Edit</button>
                  <button type="button" class="btn btn-sm btn-secondary" data-pub-cons="${escapeHtml(r.id)}" aria-label="${r.is_published ? 'Unpublish' : 'Publish'} ${escapeHtml(r.title)}">
                    ${r.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button type="button" class="btn btn-sm btn-danger" data-del-cons="${escapeHtml(r.id)}" aria-label="Delete ${escapeHtml(r.title)}">Delete</button>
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

  host.querySelectorAll('[data-edit-cons]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = rows.find((r) => r.id === btn.getAttribute('data-edit-cons'));
      if (item) openResourceModal(item, mainEl);
    });
  });

  host.querySelectorAll('[data-pub-cons]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = rows.find((r) => r.id === btn.getAttribute('data-pub-cons'));
      if (!item) return;
      btn.disabled = true;
      try {
        await adminSaveTableRow('conservation_resources', item.id, { is_published: !item.is_published });
        showToast(item.is_published ? 'Resource unpublished.' : 'Resource published.', 'success');
        await loadAndRender(mainEl);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
      }
    });
  });

  host.querySelectorAll('[data-del-cons]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = rows.find((r) => r.id === btn.getAttribute('data-del-cons'));
      if (!item) return;
      openModal({
        title: 'Delete Conservation Resource',
        bodyHtml: `
          <p>Delete <strong>${escapeHtml(item.title)}</strong> from Supabase?</p>
          <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px;">
            <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
            <button type="button" id="confirm-del-cons" class="btn btn-danger">Delete</button>
          </div>
        `,
      });
      document.getElementById('confirm-del-cons')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        try {
          await adminDeleteTableRow('conservation_resources', item.id);
          closeModal();
          showToast('Conservation resource deleted.', 'success');
          await loadAndRender(mainEl);
        } catch (err) {
          showToast(err.message, 'error');
          e.currentTarget.disabled = false;
        }
      });
    });
  });
}

function openResourceModal(existing, mainEl) {
  let pendingFile = null;
  let imagePath = existing?.image_path || '';
  const currentImg = imagePath ? getBirdImageUrl(imagePath) : '';

  openModal({
    title: existing ? 'Edit Conservation Resource' : 'Add Conservation Resource',
    bodyHtml: `
      <form id="cons-crud-form" style="display:flex; flex-direction:column; gap:14px;">
        <div class="cons-form-grid">
          <div class="form-group">
            <label class="form-label" for="cons-category">Category *</label>
            <input id="cons-category" class="form-control" required value="${escapeHtml(existing?.category || '')}" placeholder="e.g., Habitat Restoration" />
          </div>
          <div class="form-group">
            <label class="form-label" for="cons-sort">Category Sort Order *</label>
            <input id="cons-sort" type="number" min="1" class="form-control" required value="${escapeHtml(String(existing?.sort_order ?? 1))}" />
          </div>
        </div>
        <span class="form-hint">Each distinct category must have a unique sort order number.</span>

        <div class="form-group">
          <label class="form-label" for="cons-title">Title *</label>
          <input id="cons-title" class="form-control" required value="${escapeHtml(existing?.title || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="cons-url">External Reference URL (Optional)</label>
          <input id="cons-url" type="url" class="form-control" placeholder="https://..." value="${escapeHtml(existing?.external_website_url || existing?.reference_url || '')}" />
          <span class="form-hint">Must start with https:// or http://. When set, cards display a Learn More link opening in a new tab.</span>
        </div>
        <div class="form-group">
          <label class="form-label" for="cons-summary">Summary</label>
          <textarea id="cons-summary" class="form-control" style="min-height:72px;">${escapeHtml(existing?.summary || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="cons-content">Full Content *</label>
          <textarea id="cons-content" class="form-control" required>${escapeHtml(existing?.content || '')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label" for="cons-image">Optional Image (bird-images)</label>
          ${currentImg ? `<img src="${escapeHtml(currentImg)}" alt="Current resource image" style="width:120px; height:80px; object-fit:cover; border-radius:8px; border:1px solid var(--adm-border); margin-bottom:6px;" referrerpolicy="no-referrer" />` : ''}
          ${renderFileUploadControl({
            id: 'cons-image',
            accept: '.jpg,.jpeg,.png,.webp',
            buttonLabel: 'Choose file',
            initialFileName: 'No file chosen',
            ariaLabel: 'Upload conservation resource image',
          })}
          ${imagePath ? '<label style="font-size:0.82rem; margin-top:4px;"><input type="checkbox" id="cons-clear-img" /> Remove existing image</label>' : ''}
        </div>

        <div class="form-group">
          <div class="admin-toggle-card">
            <div class="admin-toggle-card__meta">
              <strong>Published Status</strong>
              <span>When published, this resource guide is visible on the public Bantay Ibon website.</span>
            </div>
            <label class="admin-switch">
              <input type="checkbox" id="cons-pub" ${existing?.is_published !== false ? 'checked' : ''} />
              <span class="admin-switch__slider"></span>
            </label>
          </div>
        </div>

        <div id="cons-err" class="form-error" style="display:none;"></div>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
          <button type="submit" id="cons-save" class="btn btn-primary">${existing ? 'Save Changes' : 'Create Resource'}</button>
        </div>
      </form>
    `,
  });

  bindFileUploadControl('cons-image', {
    fallbackText: 'No file chosen',
    onFileChange: (file) => {
      pendingFile = file || null;
    },
  });

  document.getElementById('cons-crud-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('cons-err');
    const saveBtn = document.getElementById('cons-save');
    errEl.style.display = 'none';

    const category = document.getElementById('cons-category').value.trim();
    const sortOrder = Number(document.getElementById('cons-sort').value);
    const urlCheck = validateExternalHttpUrl(document.getElementById('cons-url')?.value || '');
    if (!urlCheck.valid) {
      errEl.textContent = urlCheck.error;
      errEl.style.display = 'block';
      return;
    }

    // Enforce unique category sort order across different categories
    const conflict = rows.find(
      (r) =>
        r.id !== existing?.id &&
        Number(r.sort_order) === sortOrder &&
        String(r.category || '').trim().toLowerCase() !== category.toLowerCase()
    );
    if (conflict) {
      errEl.textContent = `Category sort order ${sortOrder} is already assigned to "${conflict.category}". Please choose a unique order number for this category.`;
      errEl.style.display = 'block';
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      const clearExisting = document.getElementById('cons-clear-img')?.checked;
      let finalImage = clearExisting ? null : imagePath || null;
      if (pendingFile) {
        finalImage = await adminUploadSpeciesImage(pendingFile);
        if (existing?.image_path) {
          await adminRemoveSpeciesImage(existing.image_path).catch(() => {});
        }
      } else if (clearExisting && existing?.image_path) {
        await adminRemoveSpeciesImage(existing.image_path).catch(() => {});
      }

      const payload = {
        category,
        sort_order: sortOrder,
        title: document.getElementById('cons-title').value.trim(),
        summary: document.getElementById('cons-summary').value.trim() || null,
        content: document.getElementById('cons-content').value.trim(),
        image_path: finalImage,
        is_published: document.getElementById('cons-pub').checked,
      };
      const hasUrlColumn = rows.some((r) => Object.prototype.hasOwnProperty.call(r, 'external_website_url'));
      if (urlCheck.url || hasUrlColumn) {
        payload.external_website_url = urlCheck.url;
      }

      await adminSaveTableRow('conservation_resources', existing?.id || null, payload);

      closeModal();
      showToast(existing ? 'Conservation resource updated.' : 'Conservation resource added.', 'success');
      await loadAndRender(mainEl);
    } catch (err) {
      const msg = String(err.message || '');
      errEl.textContent =
        msg.toLowerCase().includes('external_website_url') || msg.toLowerCase().includes('schema cache')
          ? 'Please run migration 004_conservation_external_url.sql in your Supabase SQL Editor to enable saving external reference URLs.'
          : msg || 'Unable to save conservation resource.';
      errEl.style.display = 'block';
      saveBtn.disabled = false;
      saveBtn.textContent = existing ? 'Save Changes' : 'Create Resource';
    }
  });
}
