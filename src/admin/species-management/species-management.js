import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml, sanitizeUrl } from '../../shared/js/utils/pure-logic.js';
import { filterAdminSpecies } from '../../shared/js/utils/admin-logic.js';
import {
  adminListSpecies,
  adminSaveSpecies,
  adminDeleteSpecies,
  adminUploadSpeciesImage,
  adminRemoveSpeciesImage,
} from '../../shared/js/services/admin-service.js';
import { getBirdImageUrl } from '../../shared/js/services/species-service.js';
import { renderStatusLabel } from '../../shared/js/components/status-badge.js';
import { openModal, closeModal } from '../../shared/js/components/modal.js';
import { showToast } from '../../shared/js/components/toast.js';

const STATUS_OPTIONS = [
  'Critically Endangered',
  'Endangered',
  'Vulnerable',
  'Near Threatened',
  'Least Concern',
];

let speciesRows = [];
let searchTerm = '';
let statusFilter = 'all';
let publishFilter = 'all';

mountAdminShell('species-management', async (mainEl) => {
  await loadAndRender(mainEl);
});

async function loadAndRender(mainEl) {
  mainEl.innerHTML = '<div class="skeleton-card" style="height:260px;"></div>';
  const { data, error } = await adminListSpecies();
  speciesRows = data || [];

  const publishedCount = speciesRows.filter((s) => s.is_published).length;
  const draftCount = speciesRows.length - publishedCount;

  mainEl.innerHTML = `
    <header class="admin-header">
      <div class="admin-header__titles">
        <h1>Species Management</h1>
        <p class="admin-header__subtitle">
          Curate Philippine bird taxonomy, conservation classifications, habitat details, and Supabase field photography.
        </p>
        <div class="admin-meta-summary tabular-nums">
          <span>${speciesRows.length} total species</span>
          <span aria-hidden="true">·</span>
          <span>${publishedCount} published</span>
          <span aria-hidden="true">·</span>
          <span>${draftCount} draft${draftCount === 1 ? '' : 's'}</span>
        </div>
      </div>
      <div class="admin-header__actions">
        <button type="button" id="add-species-btn" class="btn btn-primary btn-sm">+ Add Species</button>
      </div>
    </header>

    ${error ? `<div class="form-error" style="margin-bottom:16px;">${escapeHtml(error)}</div>` : ''}

    <div class="admin-toolbar">
      <div class="admin-toolbar__search">
        <input
          type="search"
          id="species-search-input"
          class="form-control"
          placeholder="Search by common name, scientific name, or habitat..."
          aria-label="Search species"
          value="${escapeHtml(searchTerm)}"
        />
      </div>
      <select id="species-status-filter" class="form-control" style="width:auto; min-width:210px;" aria-label="Filter by conservation status">
        <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>All Conservation Statuses</option>
        ${STATUS_OPTIONS.map(
          (st) => `<option value="${escapeHtml(st)}" ${statusFilter === st ? 'selected' : ''}>${escapeHtml(st)}</option>`
        ).join('')}
      </select>
      <div class="filter-bar" role="group" aria-label="Filter by publication status">
        ${[
          { key: 'all', label: 'All' },
          { key: 'published', label: 'Published' },
          { key: 'draft', label: 'Drafts' },
        ]
          .map(
            (tab) => `
          <button type="button" class="filter-btn ${publishFilter === tab.key ? 'is-active' : ''}" data-pub-filter="${tab.key}">
            ${tab.label}
          </button>
        `
          )
          .join('')}
      </div>
    </div>

    <div id="species-table-host"></div>
  `;

  document.getElementById('add-species-btn')?.addEventListener('click', () => {
    openSpeciesModal(null, mainEl);
  });

  document.getElementById('species-search-input')?.addEventListener('input', (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderTable(mainEl);
  });

  document.getElementById('species-status-filter')?.addEventListener('change', (e) => {
    statusFilter = e.target.value;
    renderTable(mainEl);
  });

  mainEl.querySelectorAll('[data-pub-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      publishFilter = btn.getAttribute('data-pub-filter') || 'all';
      mainEl.querySelectorAll('[data-pub-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderTable(mainEl);
    });
  });

  renderTable(mainEl);
}

function renderTable(mainEl) {
  const host = document.getElementById('species-table-host');
  if (!host) return;

  const filtered = filterAdminSpecies(speciesRows, { searchTerm, statusFilter, publishFilter });

  if (filtered.length === 0) {
    host.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">${speciesRows.length === 0 ? 'No Species Records in Supabase' : 'No Matching Species'}</h2>
        <p class="empty-state__desc">
          ${speciesRows.length === 0 ? 'Add a Philippine bird species record to populate the Bantay Ibon archive.' : 'Adjust your search query, conservation status, or publication filter.'}
        </p>
      </div>
    `;
    return;
  }

  host.innerHTML = `
    <div class="table-wrap">
      <table class="atlas-table">
        <thead>
          <tr>
            <th>Photo</th>
            <th>Common &amp; Scientific Name</th>
            <th>Conservation Status</th>
            <th>Publication</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((sp) => {
              const imgUrl = sp.image_path ? getBirdImageUrl(sp.image_path) : '';
              const nameLabel = sp.common_name || 'Untitled';
              return `
                <tr>
                  <td>
                    ${
                      imgUrl
                        ? `<img class="species-thumb" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(sp.image_alt || nameLabel)}" referrerpolicy="no-referrer" />`
                        : '<div class="species-thumb-empty">No photo</div>'
                    }
                  </td>
                  <td>
                    <div style="font-weight:600; color:var(--adm-ivory);">${escapeHtml(nameLabel)}</div>
                    <div class="scientific-name" style="font-size:0.84rem; color:var(--adm-sage-gray);">${escapeHtml(sp.scientific_name || '')}</div>
                  </td>
                  <td>${renderStatusLabel(sp.conservation_status)}</td>
                  <td>
                    <span class="status-label ${sp.is_published ? 'status-label--lc' : 'status-label--neutral'}">
                      ${sp.is_published ? 'Published' : 'Draft'}
                    </span>
                  </td>
                  <td>
                    <div class="table-actions">
                      <button type="button" class="btn btn-sm btn-ghost" data-edit-species="${escapeHtml(sp.id)}" aria-label="Edit ${escapeHtml(nameLabel)}">Edit</button>
                      <button type="button" class="btn btn-sm btn-secondary" data-toggle-publish="${escapeHtml(sp.id)}" aria-label="${sp.is_published ? 'Unpublish' : 'Publish'} ${escapeHtml(nameLabel)}">
                        ${sp.is_published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button type="button" class="btn btn-sm btn-danger" data-delete-species="${escapeHtml(sp.id)}" aria-label="Delete ${escapeHtml(nameLabel)}">Delete</button>
                    </div>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  host.querySelectorAll('[data-edit-species]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sp = speciesRows.find((r) => r.id === btn.getAttribute('data-edit-species'));
      if (sp) openSpeciesModal(sp, mainEl);
    });
  });

  host.querySelectorAll('[data-toggle-publish]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const sp = speciesRows.find((r) => r.id === btn.getAttribute('data-toggle-publish'));
      if (!sp) return;
      btn.disabled = true;
      try {
        await adminSaveSpecies(sp.id, { is_published: !sp.is_published });
        showToast(sp.is_published ? 'Species unpublished.' : 'Species published.', 'success');
        await loadAndRender(mainEl);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
      }
    });
  });

  host.querySelectorAll('[data-delete-species]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sp = speciesRows.find((r) => r.id === btn.getAttribute('data-delete-species'));
      if (!sp) return;
      openDeleteConfirmModal(sp, mainEl);
    });
  });
}

function openDeleteConfirmModal(sp, mainEl) {
  openModal({
    title: 'Delete Species Record',
    bodyHtml: `
      <p>Are you sure you want to permanently delete <strong>${escapeHtml(sp.common_name)}</strong>? If this species is referenced by quiz questions or journal entries, database constraints may prevent deletion.</p>
      <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:20px;">
        <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
        <button type="button" id="confirm-delete-species-btn" class="btn btn-danger">Delete Species</button>
      </div>
    `,
  });

  document.getElementById('confirm-delete-species-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await adminDeleteSpecies(sp.id);
      if (sp.image_path) {
        await adminRemoveSpeciesImage(sp.image_path).catch(() => {});
      }
      closeModal();
      showToast('Species record deleted.', 'success');
      await loadAndRender(mainEl);
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
    }
  });
}

function openSpeciesModal(existing, mainEl) {
  let pendingImagePath = existing?.image_path || '';
  let removeOldPath = null;
  let pendingFile = null;

  const currentUrl = pendingImagePath ? getBirdImageUrl(pendingImagePath) : '';

  openModal({
    title: existing ? `Edit ${existing.common_name}` : 'Add New Species',
    bodyHtml: `
      <form id="species-crud-form" class="species-form-grid">
        <div class="form-group">
          <label class="form-label" for="sp-common">Common Name *</label>
          <input id="sp-common" class="form-control" required value="${escapeHtml(existing?.common_name || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-sci">Scientific Name *</label>
          <input id="sp-sci" class="form-control" required value="${escapeHtml(existing?.scientific_name || '')}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-status">Conservation Status *</label>
          <select id="sp-status" class="form-control" required>
            ${STATUS_OPTIONS.map(
              (st) => `<option value="${escapeHtml(st)}" ${(existing?.conservation_status || 'Endangered') === st ? 'selected' : ''}>${escapeHtml(st)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-url">External Species Reference Link</label>
          <input id="sp-url" type="url" class="form-control" placeholder="https://..." value="${escapeHtml(existing?.external_website_url || '')}" />
        </div>
        <div class="form-group species-form-full">
          <label class="form-label" for="sp-desc">Description</label>
          <textarea id="sp-desc" class="form-control">${escapeHtml(existing?.description || '')}</textarea>
        </div>
        <div class="form-group species-form-full">
          <label class="form-label" for="sp-appearance">Appearance</label>
          <textarea id="sp-appearance" class="form-control">${escapeHtml(existing?.appearance || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-habitat">Habitat</label>
          <textarea id="sp-habitat" class="form-control">${escapeHtml(existing?.habitat || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-distribution">Distribution</label>
          <textarea id="sp-distribution" class="form-control">${escapeHtml(existing?.distribution || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-diet">Diet</label>
          <textarea id="sp-diet" class="form-control">${escapeHtml(existing?.diet || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-behavior">Behavior</label>
          <textarea id="sp-behavior" class="form-control">${escapeHtml(existing?.behavior || '')}</textarea>
        </div>
        <div class="form-group species-form-full">
          <label class="form-label" for="sp-threats">Threats</label>
          <textarea id="sp-threats" class="form-control">${escapeHtml(existing?.threats || '')}</textarea>
        </div>

        <div class="form-group species-form-full">
          <div class="species-spec-guide">
            <strong style="display:block; color:var(--adm-ivory); margin-bottom:4px; font-weight:600;">Species Image Size &amp; Layout Specification Guide:</strong>
            <ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px; color:var(--adm-sage-gray);">
              <li><strong>Aspect Ratio:</strong> Exactly 4:3 landscape ratio (e.g., 1200px &times; 900px recommended).</li>
              <li><strong>Layout &amp; Framing:</strong> Center the bird subject within the frame with generous breathing room around edges.</li>
              <li><strong>File Requirements:</strong> Clean JPG, PNG, or WEBP image under 5 MB with natural contrast.</li>
            </ul>
          </div>
          <label class="form-label">Bird Photograph (Supabase Storage: bird-images)</label>
          <div class="species-image-preview" id="sp-image-preview-box">
            ${
              currentUrl
                ? `<img src="${escapeHtml(currentUrl)}" alt="${escapeHtml(existing?.image_alt || existing?.common_name || 'Preview')}" id="sp-preview-img" referrerpolicy="no-referrer" />`
                : '<div class="species-thumb-empty" id="sp-preview-placeholder">No photo</div>'
            }
            <div style="flex:1; display:flex; flex-direction:column; gap:8px;">
              <input type="file" id="sp-image-file" accept=".jpg,.jpeg,.png,.webp" class="form-control" style="padding:7px;" />
              <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                <span class="form-hint">JPG, JPEG, PNG, or WEBP (max 5 MB).</span>
                ${
                  pendingImagePath
                    ? '<button type="button" id="sp-remove-img-btn" class="btn btn-sm btn-ghost">Remove Photo</button>'
                    : ''
                }
              </div>
            </div>
          </div>
        </div>

        <div class="form-group species-form-full">
          <label class="form-label" for="sp-img-alt">Image Alternative Text</label>
          <input id="sp-img-alt" class="form-control" placeholder="Descriptive accessibility alt text..." value="${escapeHtml(existing?.image_alt || '')}" />
        </div>

        <div class="form-group species-form-full">
          <label style="display:flex; align-items:center; gap:8px; font-size:0.9rem; font-weight:500;">
            <input type="checkbox" id="sp-published" ${existing?.is_published !== false ? 'checked' : ''} />
            Published (visible on the public Bantay Ibon website)
          </label>
        </div>

        <div id="sp-form-error" class="form-error species-form-full" style="display:none;"></div>

        <div class="species-form-full" style="display:flex; justify-content:flex-end; gap:10px; margin-top:6px;">
          <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
          <button type="submit" id="sp-save-btn" class="btn btn-primary">${existing ? 'Save Changes' : 'Create Species'}</button>
        </div>
      </form>
    `,
  });

  const fileInput = document.getElementById('sp-image-file');
  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    pendingFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      const box = document.getElementById('sp-image-preview-box');
      const oldImg = box.querySelector('#sp-preview-img');
      const placeholder = box.querySelector('#sp-preview-placeholder');
      if (oldImg) {
        oldImg.src = String(reader.result);
      } else if (placeholder) {
        const img = document.createElement('img');
        img.id = 'sp-preview-img';
        img.src = String(reader.result);
        img.alt = 'Selected preview';
        placeholder.replaceWith(img);
      }
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('sp-remove-img-btn')?.addEventListener('click', () => {
    if (pendingImagePath) removeOldPath = pendingImagePath;
    pendingImagePath = '';
    pendingFile = null;
    if (fileInput) fileInput.value = '';
    const oldImg = document.getElementById('sp-preview-img');
    if (oldImg) {
      const placeholder = document.createElement('div');
      placeholder.className = 'species-thumb-empty';
      placeholder.id = 'sp-preview-placeholder';
      placeholder.textContent = 'Removed';
      oldImg.replaceWith(placeholder);
    }
  });

  document.getElementById('species-crud-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('sp-form-error');
    const saveBtn = document.getElementById('sp-save-btn');
    errEl.style.display = 'none';

    const extUrlRaw = document.getElementById('sp-url').value.trim();
    if (extUrlRaw && !sanitizeUrl(extUrlRaw)) {
      errEl.textContent = 'External Reference Link must be a valid http:// or https:// URL.';
      errEl.style.display = 'block';
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      let finalImagePath = pendingImagePath;
      if (pendingFile) {
        const newPath = await adminUploadSpeciesImage(pendingFile);
        if (existing?.image_path && existing.image_path !== newPath) {
          removeOldPath = existing.image_path;
        }
        finalImagePath = newPath;
      }

      const payload = {
        common_name: document.getElementById('sp-common').value.trim(),
        scientific_name: document.getElementById('sp-sci').value.trim(),
        conservation_status: document.getElementById('sp-status').value,
        external_website_url: extUrlRaw || null,
        description: document.getElementById('sp-desc').value.trim() || null,
        appearance: document.getElementById('sp-appearance').value.trim() || null,
        habitat: document.getElementById('sp-habitat').value.trim() || null,
        distribution: document.getElementById('sp-distribution').value.trim() || null,
        diet: document.getElementById('sp-diet').value.trim() || null,
        behavior: document.getElementById('sp-behavior').value.trim() || null,
        threats: document.getElementById('sp-threats').value.trim() || null,
        image_path: finalImagePath || null,
        image_alt: document.getElementById('sp-img-alt').value.trim() || null,
        is_published: document.getElementById('sp-published').checked,
      };

      await adminSaveSpecies(existing?.id || null, payload);
      if (removeOldPath) {
        await adminRemoveSpeciesImage(removeOldPath).catch(() => {});
      }
      closeModal();
      showToast(existing ? 'Species updated.' : 'Species added.', 'success');
      await loadAndRender(mainEl);
    } catch (err) {
      errEl.textContent = err.message || 'Unable to save species.';
      errEl.style.display = 'block';
      saveBtn.disabled = false;
      saveBtn.textContent = existing ? 'Save Changes' : 'Create Species';
    }
  });
}
