import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { adminListTable, adminSaveTableRow, adminDeleteTableRow } from '../../shared/js/services/admin-service.js';
import { openModal, closeModal } from '../../shared/js/components/modal.js';
import { showToast } from '../../shared/js/components/toast.js';

const ARTICLE_TYPES = [
  { value: 'faq', label: 'FAQ' },
  { value: 'guide', label: 'Usage Guide' },
  { value: 'terms', label: 'Terms & Conditions' },
  { value: 'privacy', label: 'Privacy Notice' },
];

const ARTICLE_TYPE_LABELS = Object.fromEntries(ARTICLE_TYPES.map((t) => [t.value, t.label]));

let articles = [];
let typeFilter = 'all';
let searchTerm = '';

mountAdminShell('help-management', async (mainEl) => {
  await loadAndRender(mainEl);
});

async function loadAndRender(mainEl) {
  mainEl.innerHTML = '<div class="skeleton-card" style="height:240px;"></div>';
  const { data, error } = await adminListTable('help_articles', 'sort_order', true);
  articles = data || [];
  const publishedCount = articles.filter((a) => a.is_published).length;

  mainEl.innerHTML = `
    <header class="admin-header">
      <div class="admin-header__titles">
        <h1>Help Center Management</h1>
        <p class="admin-header__subtitle">
          Maintain FAQs, field-guide usage notes, Terms &amp; Conditions, and Privacy Notices shown across Bantay Ibon.
        </p>
        <div class="admin-meta-summary tabular-nums">
          <span>${articles.length} total articles</span>
          <span aria-hidden="true">·</span>
          <span>${publishedCount} published</span>
        </div>
      </div>
      <div class="admin-header__actions">
        <button type="button" id="add-help-btn" class="btn btn-primary btn-sm">+ Add Article</button>
      </div>
    </header>

    ${error ? `<div class="form-error" style="margin-bottom:16px;">${escapeHtml(error)}</div>` : ''}

    <div class="admin-toolbar">
      <div class="admin-toolbar__search">
        <input
          type="search"
          id="help-search-input"
          class="form-control"
          placeholder="Search help articles by title, category, or keyword..."
          aria-label="Search help center articles"
          value="${escapeHtml(searchTerm)}"
        />
      </div>
      <select id="help-type-filter" class="form-control" style="width:auto; min-width:200px;" aria-label="Filter by article type">
        <option value="all" ${typeFilter === 'all' ? 'selected' : ''}>All Article Types</option>
        ${ARTICLE_TYPES.map(
          (t) => `<option value="${t.value}" ${typeFilter === t.value ? 'selected' : ''}>${escapeHtml(t.label)}</option>`
        ).join('')}
      </select>
    </div>

    <div id="help-table-host"></div>
  `;

  document.getElementById('add-help-btn')?.addEventListener('click', () => openHelpModal(null, mainEl));
  document.getElementById('help-search-input')?.addEventListener('input', (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderTable(mainEl);
  });
  document.getElementById('help-type-filter')?.addEventListener('change', (e) => {
    typeFilter = e.target.value;
    renderTable(mainEl);
  });

  renderTable(mainEl);
}

function renderTable(mainEl) {
  const host = document.getElementById('help-table-host');
  if (!host) return;

  const filtered = articles.filter((a) => {
    if (typeFilter !== 'all' && String(a.article_type || 'faq').toLowerCase() !== typeFilter) return false;
    if (searchTerm) {
      const hay = `${a.title || ''} ${a.category || ''} ${a.content || ''}`.toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    host.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">${articles.length === 0 ? 'No Help Center Articles Found' : 'No Matching Articles'}</h2>
        <p class="empty-state__desc">Add FAQs, usage guides, Terms &amp; Conditions, or Privacy articles to Supabase.</p>
      </div>
    `;
    return;
  }

  host.innerHTML = `
    <div class="table-wrap">
      <table class="atlas-table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Title &amp; Category</th>
            <th>Type</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((a) => {
              const typeKey = String(a.article_type || 'faq').toLowerCase();
              const typeLabel = ARTICLE_TYPE_LABELS[typeKey] || typeKey.toUpperCase();
              return `
                <tr>
                  <td class="tabular-nums">${escapeHtml(String(a.sort_order ?? 1))}</td>
                  <td>
                    <div style="font-weight:600; color:var(--adm-ivory);">${escapeHtml(a.title)}</div>
                    ${a.category ? `<div class="form-hint">${escapeHtml(a.category)}</div>` : ''}
                  </td>
                  <td>
                    <span class="status-label status-label--neutral">${escapeHtml(typeLabel)}</span>
                  </td>
                  <td>
                    <span class="status-label ${a.is_published ? 'status-label--lc' : 'status-label--neutral'}">
                      ${a.is_published ? 'Published' : 'Draft'}
                    </span>
                  </td>
                  <td>
                    <div class="table-actions">
                      <button type="button" class="btn btn-sm btn-ghost" data-edit-help="${escapeHtml(a.id)}" aria-label="Edit ${escapeHtml(a.title)}">Edit</button>
                      <button type="button" class="btn btn-sm btn-secondary" data-pub-help="${escapeHtml(a.id)}" aria-label="${a.is_published ? 'Unpublish' : 'Publish'} ${escapeHtml(a.title)}">
                        ${a.is_published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button type="button" class="btn btn-sm btn-danger" data-del-help="${escapeHtml(a.id)}" aria-label="Delete ${escapeHtml(a.title)}">Delete</button>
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

  host.querySelectorAll('[data-edit-help]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = articles.find((r) => r.id === btn.getAttribute('data-edit-help'));
      if (item) openHelpModal(item, mainEl);
    });
  });

  host.querySelectorAll('[data-pub-help]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = articles.find((r) => r.id === btn.getAttribute('data-pub-help'));
      if (!item) return;
      btn.disabled = true;
      try {
        await adminSaveTableRow('help_articles', item.id, { is_published: !item.is_published });
        showToast(item.is_published ? 'Article unpublished.' : 'Article published.', 'success');
        await loadAndRender(mainEl);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
      }
    });
  });

  host.querySelectorAll('[data-del-help]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = articles.find((r) => r.id === btn.getAttribute('data-del-help'));
      if (!item) return;
      openModal({
        title: 'Delete Help Article',
        bodyHtml: `
          <p>Delete <strong>${escapeHtml(item.title)}</strong> from Supabase?</p>
          <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px;">
            <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
            <button type="button" id="confirm-del-help" class="btn btn-danger">Delete</button>
          </div>
        `,
      });
      document.getElementById('confirm-del-help')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        try {
          await adminDeleteTableRow('help_articles', item.id);
          closeModal();
          showToast('Help article deleted.', 'success');
          await loadAndRender(mainEl);
        } catch (err) {
          showToast(err.message, 'error');
          e.currentTarget.disabled = false;
        }
      });
    });
  });
}

function openHelpModal(existing, mainEl) {
  openModal({
    title: existing ? 'Edit Help Article' : 'Add Help Article',
    bodyHtml: `
      <form id="help-crud-form" style="display:flex; flex-direction:column; gap:14px;">
        <div class="form-group">
          <label class="form-label" for="hp-title">Title *</label>
          <input id="hp-title" class="form-control" required value="${escapeHtml(existing?.title || '')}" />
        </div>
        <div class="help-form-grid">
          <div class="form-group">
            <label class="form-label" for="hp-type">Article Type *</label>
            <select id="hp-type" class="form-control">
              ${ARTICLE_TYPES.map(
                (t) => `<option value="${t.value}" ${(existing?.article_type || 'faq') === t.value ? 'selected' : ''}>${escapeHtml(t.label)}</option>`
              ).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="hp-category">Category</label>
            <input id="hp-category" class="form-control" placeholder="e.g., Quizzes, Account" value="${escapeHtml(existing?.category || '')}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="hp-order">Order *</label>
            <input id="hp-order" type="number" min="1" class="form-control" required value="${escapeHtml(String(existing?.sort_order ?? articles.length + 1))}" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="hp-content">Content *</label>
          <textarea id="hp-content" class="form-control" required>${escapeHtml(existing?.content || '')}</textarea>
        </div>

        <div class="form-group">
          <div class="admin-toggle-card">
            <div class="admin-toggle-card__meta">
              <strong>Published Status</strong>
              <span>When published, this article is visible in the public Help Center.</span>
            </div>
            <label class="admin-switch">
              <input type="checkbox" id="hp-pub" ${existing?.is_published !== false ? 'checked' : ''} />
              <span class="admin-switch__slider"></span>
            </label>
          </div>
        </div>

        <div id="hp-err" class="form-error" style="display:none;"></div>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
          <button type="submit" id="hp-save" class="btn btn-primary">${existing ? 'Save Changes' : 'Create Article'}</button>
        </div>
      </form>
    `,
  });

  document.getElementById('help-crud-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('hp-err');
    const saveBtn = document.getElementById('hp-save');
    errEl.style.display = 'none';
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      await adminSaveTableRow('help_articles', existing?.id || null, {
        title: document.getElementById('hp-title').value.trim(),
        article_type: document.getElementById('hp-type').value,
        category: document.getElementById('hp-category').value.trim() || null,
        sort_order: Number(document.getElementById('hp-order').value || 1),
        content: document.getElementById('hp-content').value.trim(),
        is_published: document.getElementById('hp-pub').checked,
      });
      closeModal();
      showToast(existing ? 'Help article updated.' : 'Help article added.', 'success');
      await loadAndRender(mainEl);
    } catch (err) {
      errEl.textContent = err.message || 'Unable to save article.';
      errEl.style.display = 'block';
      saveBtn.disabled = false;
      saveBtn.textContent = existing ? 'Save Changes' : 'Create Article';
    }
  });
}
