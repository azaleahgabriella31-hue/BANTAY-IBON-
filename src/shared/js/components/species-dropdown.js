import { escapeHtml } from '../utils/pure-logic.js';
import {
  filterSpeciesOptions,
  findSpeciesById,
  formatSpeciesOptionLabel,
} from '../utils/admin-logic.js';

const SEARCH_ICON =
  '<svg class="species-dropdown__search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';

const CHEVRON_ICON =
  '<svg class="species-dropdown__chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

const CLEAR_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

const CHECK_ICON =
  '<svg class="species-dropdown__check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

/**
 * Mounts an accessible, searchable single-select species dropdown.
 * Supports async loading state, friendly error state with retry, dynamic search filtering,
 * empty search state, and optional clearable selection (nullable species_id).
 */
export function mountSpeciesDropdown({
  container,
  id = 'q-species',
  label = 'Related Species (Optional)',
  placeholder = 'Search and select a species...',
  initialSpeciesId = null,
  initialSpeciesList = [],
  fetchSpecies,
  onChange,
}) {
  if (!container) {
    return {
      getSelectedId: () => initialSpeciesId || null,
      destroy: () => {},
    };
  }

  let speciesList = Array.isArray(initialSpeciesList) ? initialSpeciesList : [];
  let selectedId = initialSpeciesId ? String(initialSpeciesId).trim() : null;
  let searchQuery = '';
  let isOpen = false;
  let isLoading = false;
  let loadError = null;
  let activeIndex = -1;
  let fetchToken = 0;

  container.innerHTML = `
    <div class="form-group species-dropdown-group">
      <label class="form-label" for="${escapeHtml(id)}-trigger">${escapeHtml(label)}</label>
      <div class="species-dropdown" id="${escapeHtml(id)}-root">
        <div class="species-dropdown__control">
          <button
            type="button"
            id="${escapeHtml(id)}-trigger"
            class="species-dropdown__trigger"
            aria-haspopup="listbox"
            aria-expanded="false"
            aria-controls="${escapeHtml(id)}-listbox"
          >
            <span class="species-dropdown__value is-placeholder">${escapeHtml(placeholder)}</span>
            <span class="species-dropdown__indicators">
              <span class="species-dropdown__spinner" data-role="trigger-spinner" hidden aria-hidden="true"></span>
              ${CHEVRON_ICON}
            </span>
          </button>
          <button
            type="button"
            class="species-dropdown__clear"
            data-role="clear-btn"
            aria-label="Clear selected species"
            title="Clear selection"
            hidden
          >
            ${CLEAR_ICON}
          </button>
        </div>

        <div class="species-dropdown__panel" id="${escapeHtml(id)}-panel" hidden>
          <div class="species-dropdown__search-wrap">
            ${SEARCH_ICON}
            <input
              type="search"
              id="${escapeHtml(id)}-search"
              class="form-control species-dropdown__search-input"
              placeholder="Search species by name..."
              aria-label="Search species"
              autocomplete="off"
            />
          </div>
          <div
            class="species-dropdown__list"
            id="${escapeHtml(id)}-listbox"
            role="listbox"
            aria-label="Species options"
          ></div>
        </div>
      </div>
      <div class="species-dropdown__feedback" data-role="feedback" aria-live="polite"></div>
      <span class="form-hint">Optional. Link this question to a specific bird species, or leave unselected for general questions.</span>
    </div>
  `;

  const rootEl = container.querySelector(`#${CSS.escape(id)}-root`);
  const triggerEl = container.querySelector(`#${CSS.escape(id)}-trigger`);
  const valueEl = triggerEl.querySelector('.species-dropdown__value');
  const spinnerEl = triggerEl.querySelector('[data-role="trigger-spinner"]');
  const clearBtn = container.querySelector('[data-role="clear-btn"]');
  const panelEl = container.querySelector(`#${CSS.escape(id)}-panel`);
  const searchInput = container.querySelector(`#${CSS.escape(id)}-search`);
  const listboxEl = container.querySelector(`#${CSS.escape(id)}-listbox`);
  const feedbackEl = container.querySelector('[data-role="feedback"]');

  function getFiltered() {
    return filterSpeciesOptions(speciesList, searchQuery);
  }

  function renderTrigger() {
    const selectedSpecies = findSpeciesById(speciesList, selectedId);
    spinnerEl.hidden = !isLoading;

    if (selectedSpecies) {
      const formatted = formatSpeciesOptionLabel(selectedSpecies);
      valueEl.classList.remove('is-placeholder');
      valueEl.innerHTML = `
        <span class="species-dropdown__selected-common">${escapeHtml(formatted.commonName)}</span>
        ${
          formatted.scientificName
            ? `<span class="species-dropdown__selected-sci">${escapeHtml(formatted.scientificName)}</span>`
            : ''
        }
      `;
      clearBtn.hidden = false;
    } else if (isLoading && selectedId) {
      valueEl.classList.add('is-placeholder');
      valueEl.textContent = 'Loading selected species...';
      clearBtn.hidden = false;
    } else if (isLoading) {
      valueEl.classList.add('is-placeholder');
      valueEl.textContent = 'Loading species...';
      clearBtn.hidden = true;
    } else {
      valueEl.classList.add('is-placeholder');
      valueEl.textContent = placeholder;
      clearBtn.hidden = true;
    }

    rootEl.classList.toggle('is-open', isOpen);
    rootEl.classList.toggle('has-selection', Boolean(selectedSpecies || selectedId));
    triggerEl.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  function renderFeedback() {
    if (loadError) {
      feedbackEl.innerHTML = `
        <div class="species-dropdown__error" role="alert">
          <span class="species-dropdown__error-text">${escapeHtml(loadError)}</span>
          <button type="button" class="btn btn-sm btn-ghost species-dropdown__retry-btn" data-role="retry-btn">Retry</button>
        </div>
      `;
      feedbackEl.querySelector('[data-role="retry-btn"]')?.addEventListener('click', () => {
        void loadSpecies();
      });
      return;
    }

    if (isLoading) {
      feedbackEl.innerHTML = `<div class="species-dropdown__loading-hint">Loading species from Supabase...</div>`;
      return;
    }

    feedbackEl.innerHTML = '';
  }

  function renderList() {
    if (isLoading) {
      listboxEl.innerHTML = `
        <div class="species-dropdown__state" role="status">
          <span class="species-dropdown__spinner" aria-hidden="true"></span>
          <span>Loading available species...</span>
        </div>
      `;
      return;
    }

    if (loadError) {
      listboxEl.innerHTML = `
        <div class="species-dropdown__state species-dropdown__state--error" role="alert">
          <p>${escapeHtml(loadError)}</p>
          <button type="button" class="btn btn-sm btn-secondary" data-role="panel-retry-btn">Try Again</button>
        </div>
      `;
      listboxEl.querySelector('[data-role="panel-retry-btn"]')?.addEventListener('click', () => {
        void loadSpecies();
      });
      return;
    }

    if (speciesList.length === 0) {
      listboxEl.innerHTML = `
        <div class="species-dropdown__state">
          <p>No species found in the database yet.</p>
        </div>
      `;
      return;
    }

    const filtered = getFiltered();
    if (filtered.length === 0) {
      listboxEl.innerHTML = `
        <div class="species-dropdown__state">
          <p>No species match "${escapeHtml(searchQuery.trim())}".</p>
          <button type="button" class="btn btn-sm btn-ghost" data-role="clear-search-btn">Clear search</button>
        </div>
      `;
      listboxEl.querySelector('[data-role="clear-search-btn"]')?.addEventListener('click', () => {
        searchQuery = '';
        searchInput.value = '';
        activeIndex = -1;
        renderList();
        searchInput.focus();
      });
      return;
    }

    if (activeIndex >= filtered.length) {
      activeIndex = filtered.length - 1;
    }

    listboxEl.innerHTML = filtered
      .map((sp, idx) => {
        const formatted = formatSpeciesOptionLabel(sp);
        const isSelected = selectedId && String(sp.id) === selectedId;
        const isHighlighted = idx === activeIndex;
        return `
          <button
            type="button"
            role="option"
            class="species-dropdown__option ${isSelected ? 'is-selected' : ''} ${isHighlighted ? 'is-highlighted' : ''}"
            data-species-id="${escapeHtml(sp.id)}"
            data-opt-idx="${idx}"
            aria-selected="${isSelected ? 'true' : 'false'}"
          >
            <span class="species-dropdown__option-main">
              <span class="species-dropdown__option-common">${escapeHtml(formatted.commonName)}</span>
              ${
                formatted.scientificName
                  ? `<span class="species-dropdown__option-sci">${escapeHtml(formatted.scientificName)}</span>`
                  : ''
              }
            </span>
            <span class="species-dropdown__option-meta">
              ${!formatted.isPublished ? '<span class="species-dropdown__draft-tag">Draft</span>' : ''}
              ${isSelected ? CHECK_ICON : ''}
            </span>
          </button>
        `;
      })
      .join('');

    listboxEl.querySelectorAll('.species-dropdown__option').forEach((optBtn) => {
      optBtn.addEventListener('click', () => {
        const chosenId = optBtn.getAttribute('data-species-id') || null;
        selectSpecies(chosenId);
      });
    });

    if (activeIndex >= 0) {
      const highlighted = listboxEl.querySelector(`[data-opt-idx="${activeIndex}"]`);
      highlighted?.scrollIntoView({ block: 'nearest' });
    }
  }

  function openPanel() {
    if (isOpen) return;
    isOpen = true;
    panelEl.hidden = false;
    activeIndex = -1;
    renderTrigger();
    renderList();
    window.requestAnimationFrame(() => {
      searchInput.focus();
    });
  }

  function closePanel({ restoreFocus = false } = {}) {
    if (!isOpen) return;
    isOpen = false;
    panelEl.hidden = true;
    activeIndex = -1;
    renderTrigger();
    if (restoreFocus) {
      triggerEl.focus();
    }
  }

  function selectSpecies(newId) {
    const previousId = selectedId;
    selectedId = newId ? String(newId).trim() : null;
    const selectedSpecies = findSpeciesById(speciesList, selectedId);
    closePanel({ restoreFocus: true });
    renderTrigger();
    onChange?.(selectedId, selectedSpecies, { previousId });
  }

  async function loadSpecies() {
    if (typeof fetchSpecies !== 'function') return;
    const token = ++fetchToken;
    isLoading = true;
    loadError = null;
    renderTrigger();
    renderFeedback();
    if (isOpen) renderList();

    try {
      const result = await fetchSpecies();
      if (token !== fetchToken) return;
      if (result?.error) {
        loadError = result.error;
      } else {
        speciesList = Array.isArray(result?.data) ? result.data : [];
        loadError = null;
      }
    } catch (err) {
      if (token !== fetchToken) return;
      loadError = err?.message || 'Unable to load the species list. Please try again.';
    } finally {
      if (token === fetchToken) {
        isLoading = false;
        renderTrigger();
        renderFeedback();
        if (isOpen) renderList();
      }
    }
  }

  triggerEl.addEventListener('click', () => {
    if (isOpen) {
      closePanel();
    } else {
      openPanel();
    }
  });

  triggerEl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openPanel();
    }
  });

  clearBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const previousId = selectedId;
    selectedId = null;
    searchQuery = '';
    searchInput.value = '';
    renderTrigger();
    if (isOpen) renderList();
    onChange?.(null, null, { previousId });
    triggerEl.focus();
  });

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    activeIndex = searchQuery.trim() ? 0 : -1;
    renderList();
  });

  const onPanelKeyDown = (e) => {
    if (!isOpen) return;
    const filtered = getFiltered();

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        activeIndex = (activeIndex + 1) % filtered.length;
        renderList();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        activeIndex = activeIndex <= 0 ? filtered.length - 1 : activeIndex - 1;
        renderList();
      }
    } else if (e.key === 'Enter' && document.activeElement === searchInput) {
      e.preventDefault();
      const target = activeIndex >= 0 ? filtered[activeIndex] : filtered.length === 1 ? filtered[0] : null;
      if (target) {
        selectSpecies(target.id);
      }
    }
  };

  const onDocumentKeyDownCapture = (e) => {
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      e.stopPropagation();
      closePanel({ restoreFocus: true });
    }
  };

  rootEl.addEventListener('keydown', onPanelKeyDown);
  document.addEventListener('keydown', onDocumentKeyDownCapture, true);

  const onDocumentPointerDown = (e) => {
    if (isOpen && !rootEl.contains(e.target)) {
      closePanel();
    }
  };
  document.addEventListener('mousedown', onDocumentPointerDown);

  renderTrigger();
  renderFeedback();

  if (typeof fetchSpecies === 'function') {
    void loadSpecies();
  }

  return {
    getSelectedId: () => selectedId || null,
    reload: () => loadSpecies(),
    destroy: () => {
      fetchToken += 1;
      document.removeEventListener('mousedown', onDocumentPointerDown);
      document.removeEventListener('keydown', onDocumentKeyDownCapture, true);
    },
  };
}
