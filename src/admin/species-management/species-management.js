import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml, sanitizeUrl } from '../../shared/js/utils/pure-logic.js';
import {
  ALLOWED_ADMIN_SPECIES_STATUSES,
  filterAdminSpecies,
  resolveAdminSpeciesFormStatus,
} from '../../shared/js/utils/admin-logic.js';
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
import { renderFileUploadControl, bindFileUploadControl } from '../../shared/js/components/file-upload.js';

const STATUS_OPTIONS = ALLOWED_ADMIN_SPECIES_STATUSES;

const SEARCH_ICON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;

let speciesRows = [];
let searchTerm = '';
let statusFilter = 'all';
let publishFilter = 'all';
let selectedSpeciesId = null;

mountAdminShell('species-management', async (mainEl) => {
  await loadAndRender(mainEl);
  const editId = new URLSearchParams(window.location.search).get('edit');
  if (editId) {
    const target = speciesRows.find((r) => String(r.id) === editId);
    if (target) {
      selectedSpeciesId = target.id;
      renderWorkspace(mainEl);
      openSpeciesModal(target, mainEl);
    }
    const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
    window.history.replaceState({}, '', cleanUrl);
  }
});

function formatHabitatAndRange(sp) {
  const habitat = String(sp?.habitat || '').trim();
  const distribution = String(sp?.distribution || '').trim();
  if (habitat && distribution) {
    const normHab = habitat.toLowerCase();
    const normDist = distribution.toLowerCase();
    if (normHab.includes(normDist)) return habitat;
    if (normDist.includes(normHab)) return distribution;
    return `${habitat} — ${distribution}`;
  }
  return habitat || distribution || '';
}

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

    <div class="species-toolbar">
      <div class="species-search-wrap">
        <span class="species-search-wrap__icon">${SEARCH_ICON_SVG}</span>
        <input
          type="search"
          id="species-search-input"
          class="form-control species-search-input"
          placeholder="Search by common name, scientific name, or habitat..."
          aria-label="Search species"
          value="${escapeHtml(searchTerm)}"
        />
      </div>
      <div class="species-toolbar__controls">
        <select id="species-status-filter" class="form-control species-status-select" aria-label="Filter by conservation status">
          <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>All Conservation Statuses</option>
          ${STATUS_OPTIONS.map(
            (st) => `<option value="${escapeHtml(st)}" ${statusFilter === st ? 'selected' : ''}>${escapeHtml(st)}</option>`
          ).join('')}
        </select>
        <div class="species-filter-pills" role="group" aria-label="Filter by publication status">
          ${[
            { key: 'all', label: 'All' },
            { key: 'published', label: 'Published' },
            { key: 'draft', label: 'Drafts' },
          ]
            .map(
              (tab) => `
            <button
              type="button"
              class="species-filter-pill ${publishFilter === tab.key ? 'is-active' : ''}"
              data-pub-filter="${tab.key}"
              aria-pressed="${publishFilter === tab.key ? 'true' : 'false'}"
            >
              ${tab.label}
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    </div>

    <div id="species-workspace-host"></div>
  `;

  document.getElementById('add-species-btn')?.addEventListener('click', () => {
    openSpeciesModal(null, mainEl);
  });

  document.getElementById('species-search-input')?.addEventListener('input', (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderWorkspace(mainEl);
  });

  document.getElementById('species-status-filter')?.addEventListener('change', (e) => {
    statusFilter = e.target.value;
    renderWorkspace(mainEl);
  });

  mainEl.querySelectorAll('[data-pub-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      publishFilter = btn.getAttribute('data-pub-filter') || 'all';
      mainEl.querySelectorAll('[data-pub-filter]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      renderWorkspace(mainEl);
    });
  });

  renderWorkspace(mainEl);
}

function renderWorkspace(mainEl) {
  const host = document.getElementById('species-workspace-host');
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

  let selected = filtered.find((sp) => String(sp.id) === String(selectedSpeciesId));
  if (!selected) {
    selected = filtered[0];
    selectedSpeciesId = selected.id;
  }

  const selectedImgUrl = selected.image_path ? getBirdImageUrl(selected.image_path) : '';
  const selectedName = selected.common_name || 'Untitled';
  const habitatRangeText = formatHabitatAndRange(selected);

  host.innerHTML = `
    <div class="species-split-workspace">
      <section class="species-directory-card" aria-label="Species directory">
        <div class="species-directory-card__header">
          <span class="species-directory-card__title tabular-nums">SPECIES DIRECTORY (${filtered.length})</span>
          <span class="species-directory-card__hint">Select a row to inspect</span>
        </div>
        <div class="species-directory-list" role="list">
          ${filtered
            .map((sp) => {
              const imgUrl = sp.image_path ? getBirdImageUrl(sp.image_path) : '';
              const nameLabel = sp.common_name || 'Untitled';
              const isSelected = String(sp.id) === String(selected.id);
              return `
                <button
                  type="button"
                  class="species-dir-row ${isSelected ? 'is-selected' : ''}"
                  data-select-species="${escapeHtml(sp.id)}"
                  aria-pressed="${isSelected ? 'true' : 'false'}"
                >
                  <div class="species-dir-row__left">
                    ${
                      imgUrl
                        ? `<img class="species-dir-thumb" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(sp.image_alt || nameLabel)}" referrerpolicy="no-referrer" />`
                        : '<div class="species-dir-thumb-empty">No photo</div>'
                    }
                    <div class="species-dir-row__meta">
                      <span class="species-dir-row__name">${escapeHtml(nameLabel)}</span>
                      <span class="species-dir-row__sci">${escapeHtml(sp.scientific_name || '')}</span>
                    </div>
                  </div>
                  <div class="species-dir-row__badges">
                    ${renderStatusLabel(sp.conservation_status)}
                    <span class="status-label ${sp.is_published ? 'status-label--lc' : 'status-label--neutral'}">
                      ${sp.is_published ? 'Published' : 'Draft'}
                    </span>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      </section>

      <aside class="species-inspector-card" aria-label="Specimen Inspector">
        <div class="species-inspector__header">
          <span class="species-inspector__eyebrow">SPECIMEN INSPECTOR</span>
          <span class="status-label ${selected.is_published ? 'status-label--lc' : 'status-label--neutral'}">
            ${selected.is_published ? 'Published' : 'Draft'}
          </span>
        </div>

        <div class="species-inspector__media">
          ${
            selectedImgUrl
              ? `<img src="${escapeHtml(selectedImgUrl)}" alt="${escapeHtml(selected.image_alt || selectedName)}" referrerpolicy="no-referrer" />`
              : `<div class="species-inspector__media-empty">
                  <strong>No photo uploaded</strong>
                  <span>Click Edit to attach specimen media</span>
                </div>`
          }
        </div>

        <div class="species-inspector__identity">
          <h2 class="species-inspector__name">${escapeHtml(selectedName)}</h2>
          <p class="species-inspector__sci">${escapeHtml(selected.scientific_name || '')}</p>
        </div>

        <div class="species-inspector__details">
          <div class="species-inspector__kv-row">
            <span class="species-inspector__kv-label">Conservation Status</span>
            ${renderStatusLabel(selected.conservation_status)}
          </div>
          <div class="species-inspector__kv-box">
            <div class="species-inspector__kv-label">Habitat &amp; Range</div>
            <div class="species-inspector__kv-value ${habitatRangeText ? '' : 'is-empty'}">
              ${habitatRangeText ? escapeHtml(habitatRangeText) : 'No habitat or distribution notes recorded yet.'}
            </div>
          </div>
        </div>

        <div class="species-inspector__actions">
          <button
            type="button"
            class="btn btn-sm btn-secondary"
            data-inspector-edit="${escapeHtml(selected.id)}"
            aria-label="Edit ${escapeHtml(selectedName)}"
          >
            Edit
          </button>
          <button
            type="button"
            class="btn btn-sm btn-secondary"
            data-inspector-toggle="${escapeHtml(selected.id)}"
            aria-label="${selected.is_published ? 'Unpublish' : 'Publish'} ${escapeHtml(selectedName)}"
          >
            ${selected.is_published ? 'Unpublish' : 'Publish'}
          </button>
          <button
            type="button"
            class="btn btn-sm btn-danger"
            data-inspector-delete="${escapeHtml(selected.id)}"
            aria-label="Delete ${escapeHtml(selectedName)}"
          >
            Delete
          </button>
        </div>
      </aside>
    </div>
  `;

  host.querySelectorAll('[data-select-species]').forEach((rowBtn) => {
    rowBtn.addEventListener('click', () => {
      const nextId = rowBtn.getAttribute('data-select-species');
      if (!nextId || String(nextId) === String(selectedSpeciesId)) return;
      selectedSpeciesId = nextId;
      renderWorkspace(mainEl);
    });
  });

  host.querySelector('[data-inspector-edit]')?.addEventListener('click', (e) => {
    const id = e.currentTarget.getAttribute('data-inspector-edit');
    const sp = speciesRows.find((r) => String(r.id) === String(id));
    if (sp) openSpeciesModal(sp, mainEl);
  });

  host.querySelector('[data-inspector-toggle]')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const id = btn.getAttribute('data-inspector-toggle');
    const sp = speciesRows.find((r) => String(r.id) === String(id));
    if (!sp) return;
    btn.disabled = true;
    try {
      await adminSaveSpecies(sp.id, { is_published: !sp.is_published });
      selectedSpeciesId = sp.id;
      showToast(sp.is_published ? 'Species unpublished.' : 'Species published.', 'success');
      await loadAndRender(mainEl);
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
    }
  });

  host.querySelector('[data-inspector-delete]')?.addEventListener('click', (e) => {
    const id = e.currentTarget.getAttribute('data-inspector-delete');
    const sp = speciesRows.find((r) => String(r.id) === String(id));
    if (sp) openDeleteConfirmModal(sp, mainEl);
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
      if (String(selectedSpeciesId) === String(sp.id)) {
        selectedSpeciesId = null;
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
              (st) => `<option value="${escapeHtml(st)}" ${resolveAdminSpeciesFormStatus(existing?.conservation_status) === st ? 'selected' : ''}>${escapeHtml(st)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-url">Reference Link</label>
          <input id="sp-url" type="url" class="form-control" placeholder="https://..." value="${escapeHtml(existing?.external_website_url || '')}" />
        </div>
        <div class="form-group species-form-full">
          <label class="form-label" for="sp-desc">Description</label>
          <textarea id="sp-desc" rows="5" class="form-control species-textarea-tall">${escapeHtml(existing?.description || '')}</textarea>
        </div>
        <div class="form-group species-form-full">
          <label class="form-label" for="sp-appearance">Appearance</label>
          <textarea id="sp-appearance" rows="5" class="form-control species-textarea-tall">${escapeHtml(existing?.appearance || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-habitat">Habitat</label>
          <textarea id="sp-habitat" rows="5" class="form-control species-textarea-tall">${escapeHtml(existing?.habitat || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-distribution">Distribution</label>
          <textarea id="sp-distribution" rows="5" class="form-control species-textarea-tall">${escapeHtml(existing?.distribution || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-diet">Diet</label>
          <textarea id="sp-diet" rows="5" class="form-control species-textarea-tall">${escapeHtml(existing?.diet || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label" for="sp-behavior">Behavior</label>
          <textarea id="sp-behavior" rows="5" class="form-control species-textarea-tall">${escapeHtml(existing?.behavior || '')}</textarea>
        </div>
        <div class="form-group species-form-full">
          <label class="form-label" for="sp-threats">Threats</label>
          <textarea id="sp-threats" rows="5" class="form-control species-textarea-tall">${escapeHtml(existing?.threats || '')}</textarea>
        </div>

        <div class="form-group species-form-full">
          <div class="species-spec-guide">
            <strong style="display:block; color:var(--adm-ivory); margin-bottom:4px; font-weight:600;">Species Image Size &amp; Layout Specification Guide:</strong>
            <ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px; color:var(--adm-sage-gray);">
              <li><strong>Aspect Ratio:</strong> Exactly 4:3 landscape ratio (e.g., 1200px &times; 900px recommended).</li>
              <li><strong>File Requirements:</strong> Clean JPG, PNG, or WEBP image under 5 MB with natural contrast.</li>
            </ul>
          </div>
          <label class="form-label" for="sp-image-file">Bird Photograph (Supabase Storage: bird-images)</label>
          <div style="display:flex; flex-direction:column; gap:12px;">
            <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
              <div style="max-width:320px; flex:1;">
                ${renderFileUploadControl({
                  id: 'sp-image-file',
                  accept: '.jpg,.jpeg,.png,.webp',
                  buttonLabel: 'Choose file',
                  initialFileName: 'No file chosen',
                  ariaLabel: 'Upload bird photograph',
                })}
              </div>
              <span class="form-hint">JPG, JPEG, PNG, or WEBP (max 5 MB).</span>
              ${
                pendingImagePath
                  ? '<button type="button" id="sp-remove-img-btn" class="btn btn-sm btn-ghost">Remove Photo</button>'
                  : ''
              }
            </div>
            <div class="species-image-preview-large" id="sp-image-preview-box">
              ${
                currentUrl
                  ? `<img src="${escapeHtml(currentUrl)}" alt="${escapeHtml(existing?.image_alt || existing?.common_name || 'Preview')}" id="sp-preview-img" referrerpolicy="no-referrer" />`
                  : '<div class="species-thumb-empty-large" id="sp-preview-placeholder">No photograph selected yet. Choose a file above to inspect preview.</div>'
              }
            </div>
          </div>
        </div>

        <div class="form-group species-form-full">
          <label class="form-label" for="sp-img-alt">Image Alternative Text</label>
          <input id="sp-img-alt" class="form-control" placeholder="Descriptive accessibility alt text..." value="${escapeHtml(existing?.image_alt || '')}" />
        </div>

        <div class="form-group species-form-full">
          <div class="admin-toggle-card">
            <div class="admin-toggle-card__meta">
              <strong>Published Status</strong>
              <span>When published, this species is visible on the public Bantay Ibon website archive.</span>
            </div>
            <label class="admin-switch">
              <input type="checkbox" id="sp-published" ${existing?.is_published !== false ? 'checked' : ''} />
              <span class="admin-switch__slider"></span>
            </label>
          </div>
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
  const { setFileName } = bindFileUploadControl('sp-image-file', {
    fallbackText: 'No file chosen',
    onFileChange: (file) => {
      if (!file) return;
      pendingFile = file;
      const reader = new FileReader();
      reader.onload = () => {
        const box = document.getElementById('sp-image-preview-box');
        const oldImg = box?.querySelector('#sp-preview-img');
        const placeholder = box?.querySelector('#sp-preview-placeholder');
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
    },
  });

  document.getElementById('sp-remove-img-btn')?.addEventListener('click', () => {
    if (pendingImagePath) removeOldPath = pendingImagePath;
    pendingImagePath = '';
    pendingFile = null;
    if (fileInput) fileInput.value = '';
    setFileName('No file chosen', false);
    const box = document.getElementById('sp-image-preview-box');
    if (box) {
      box.innerHTML = '<div class="species-thumb-empty-large" id="sp-preview-placeholder">Photograph removed. Choose a new file above to preview.</div>';
    }
  });

  document.getElementById('species-crud-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('sp-form-error');
    const saveBtn = document.getElementById('sp-save-btn');
    errEl.style.display = 'none';

    const extUrlRaw = document.getElementById('sp-url').value.trim();
    if (extUrlRaw && !sanitizeUrl(extUrlRaw)) {
      errEl.textContent = 'Reference Link must be a valid http:// or https:// URL.';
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

      const saved = await adminSaveSpecies(existing?.id || null, payload);
      if (saved?.id) {
        selectedSpeciesId = saved.id;
      }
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
