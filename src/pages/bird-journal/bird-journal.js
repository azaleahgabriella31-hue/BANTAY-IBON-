import { initPublicPage } from '../../shared/js/app-init.js';
import {
  escapeHtml,
  formatFileSizeLabel,
  renderSafeMarkdown,
  shouldShowStarterSuggestions,
  validateUploadFile,
} from '../../shared/js/utils/pure-logic.js';
import {
  createJournalEntry,
  deleteJournalEntry,
  fetchJournalEntries,
  getPrivateJournalImageUrl,
  updateJournalEntry,
  uploadJournalImage,
} from '../../shared/js/services/bird-journal-service.js';
import { uploadAiAttachment } from '../../shared/js/services/ai-chat-service.js';
import { fetchPublishedSpecies } from '../../shared/js/services/species-service.js';
import { identifyBirdImage, streamGeminiChat } from '../../shared/js/services/gemini-stream-service.js';
import { renderImageWithFallback, attachImageErrorHandlers } from '../../shared/js/components/image-loader.js';
import { clearActiveFollowUps, renderBirdieMessageExtras } from '../../shared/js/components/birdie-message-ui.js';
import { openModal, closeModal } from '../../shared/js/components/modal.js';
import { showToast } from '../../shared/js/components/toast.js';
import { renderFileUploadControl, bindFileUploadControl } from '../../shared/js/components/file-upload.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

const ENTRY_SUGGESTIONS = [
  "What stands out about this bird's appearance?",
  'What other species could look similar?',
  'What details should I record next?',
];

const GENERAL_SUGGESTIONS = [
  'What features should I record during a sighting?',
  'How do I describe plumage and beak shape?',
  'Could a garden sighting be a Philippine endemic?',
];

let currentUser = null;
let entries = [];
let speciesList = [];
let selectedEntryId = null;
let activeJournalConvId = null;
let lastAiText = '';
let activeController = null;
let isStreaming = false;
let searchText = '';
let statusFilter = 'all';
let hasFocusedJournalInput = false;
let hasAskedJournalAi = false;
let pendingAiFile = null;
let pendingAiPreviewUrl = null;

async function initBirdJournal() {
  const { authContext } = await initPublicPage({ pageKey: 'bird-journal', enableWidget: false });
  currentUser = authContext?.user || null;

  const root = document.getElementById('journal-entries-root');
  if (!currentUser) {
    document.getElementById('add-observation-btn').disabled = true;
    document.getElementById('journal-ai-sidebar').style.display = 'none';
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">Sign In to Access Your Private Bird Journal</h2>
        <p class="empty-state__desc">
          Your Bird Journal is private to your account. Sign in to record personal sightings, upload photos, and ask Birdie about your observations.
        </p>
        <a href="/src/pages/login/login.html?next=${encodeURIComponent('/src/pages/bird-journal/bird-journal.html')}" class="btn btn-primary" style="margin-top:8px;">Sign In</a>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  bindJournalControls();
  const [spRes] = await Promise.all([fetchPublishedSpecies(), reloadEntries()]);
  speciesList = spRes.data || [];
  renderSidebarWelcome();
}

function bindJournalControls() {
  const layout = document.getElementById('journal-layout');
  const sidebar = document.getElementById('journal-ai-sidebar');

  document.getElementById('add-observation-btn').addEventListener('click', () => openEntryModal(null));
  document.getElementById('toggle-journal-ai-btn').addEventListener('click', () => {
    if (window.innerWidth <= 1024) {
      sidebar.classList.toggle('is-mobile-open');
    } else {
      layout.classList.toggle('is-ai-collapsed');
    }
  });
  document.getElementById('close-journal-ai-btn').addEventListener('click', () => {
    if (window.innerWidth <= 1024) {
      sidebar.classList.remove('is-mobile-open');
    } else {
      layout.classList.add('is-ai-collapsed');
    }
  });

  document.getElementById('journal-search').addEventListener('input', (e) => {
    searchText = e.target.value.trim().toLowerCase();
    renderEntries();
  });
  document.getElementById('journal-status-filter').addEventListener('change', (e) => {
    statusFilter = e.target.value;
    renderEntries();
  });

  document.getElementById('journal-ai-stop').addEventListener('click', () => activeController?.abort());

  const attachBtn = document.getElementById('journal-ai-attach-btn');
  const fileInput = document.getElementById('journal-ai-file');

  attachBtn?.addEventListener('click', () => {
    if (!currentUser || isStreaming) return;
    fileInput?.click();
  });

  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;

    const check = validateUploadFile(file, { allowDocuments: true });
    if (!check.valid) {
      showToast(check.error, 'error');
      return;
    }

    setPendingAiAttachment(file, check);
  });

  const jInput = document.getElementById('journal-ai-input');
  const activateJournalSuggestions = () => {
    hasFocusedJournalInput = true;
    syncJournalSuggestionsVisibility();
  };
  jInput.addEventListener('focus', activateJournalSuggestions);
  jInput.addEventListener('click', activateJournalSuggestions);
  jInput.addEventListener('input', () => {
    hasFocusedJournalInput = true;
    syncJournalSuggestionsVisibility();
  });

  jInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      askJournalAi(jInput.value);
    }
  });

  document.getElementById('journal-ai-form').addEventListener('submit', (e) => {
    e.preventDefault();
    askJournalAi(jInput.value);
  });

  document.getElementById('save-ai-suggestion-btn').addEventListener('click', async () => {
    if (!selectedEntryId || !lastAiText) return;
    try {
      await updateJournalEntry(currentUser.id, selectedEntryId, {
        ai_identification_result: lastAiText.slice(0, 2000),
        identification_status: 'ai_suggested',
      });
      showToast('AI identification suggestion saved to your journal entry.', 'success');
      document.getElementById('journal-ai-save-bar').style.display = 'none';
      await reloadEntries();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

async function reloadEntries() {
  const { data, error } = await fetchJournalEntries(currentUser.id);
  const root = document.getElementById('journal-entries-root');
  if (error) {
    root.innerHTML = `<div class="empty-state" data-reveal><h2 class="empty-state__title">Unable to Load Journal</h2><p class="empty-state__desc">${escapeHtml(error)}</p></div>`;
    observeRevealElements(root);
    return;
  }
  entries = data || [];
  await renderEntries();
}

async function renderEntries() {
  const root = document.getElementById('journal-entries-root');
  const filtered = entries.filter((e) => {
    if (statusFilter !== 'all' && e.identification_status !== statusFilter) return false;
    if (searchText) {
      const hay = `${e.common_name || ''} ${e.scientific_name || ''} ${e.location || ''} ${e.description || ''} ${e.notes || ''}`.toLowerCase();
      return hay.includes(searchText);
    }
    return true;
  });

  if (filtered.length === 0) {
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">${entries.length === 0 ? 'Your Bird Journal Is Empty' : 'No Matching Observations'}</h2>
        <p class="empty-state__desc">
          ${
            entries.length === 0
              ? 'Record your first bird sighting — even if you do not know the species yet.'
              : 'Try clearing your search or identification status filter.'
          }
        </p>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  const signedUrls = await Promise.all(
    filtered.map((e) => (e.image_path ? getPrivateJournalImageUrl(e.image_path) : Promise.resolve('')))
  );

  root.innerHTML = `<div class="journal-cards">
    ${filtered
      .map((entry, idx) => {
        const statusLabel =
          entry.identification_status === 'user_confirmed'
            ? 'Confirmed'
            : entry.identification_status === 'ai_suggested'
              ? 'AI Suggested'
              : 'Unidentified';
        const statusTone =
          entry.identification_status === 'user_confirmed'
            ? 'status-label--lc'
            : entry.identification_status === 'ai_suggested'
              ? 'status-label--vu'
              : 'status-label--neutral';

        return `
          <article class="atlas-panel journal-card ${entry.id === selectedEntryId ? 'is-focused' : ''}" data-reveal${idx % 2 === 1 ? ' data-reveal-delay="1"' : ''}>
            ${
              signedUrls[idx]
                ? `<div class="journal-card__media">${renderImageWithFallback({
                    src: signedUrls[idx],
                    alt: `${entry.common_name} sighting`,
                    caption: entry.common_name,
                  })}</div>`
                : ''
            }
            <div class="meta-line">
              <span class="status-label ${statusTone}">${statusLabel}</span>
              <span class="meta-sep">&middot;</span>
              <span class="tabular-nums">${escapeHtml(entry.observation_date || '')}</span>
              ${entry.location ? `<span class="meta-sep">&middot;</span><span>${escapeHtml(entry.location)}</span>` : ''}
            </div>
            <h2 style="font-size:1.25rem;">${escapeHtml(entry.common_name || 'Unidentified Bird')}</h2>
            ${entry.scientific_name ? `<p class="scientific-name">${escapeHtml(entry.scientific_name)}</p>` : ''}
            ${entry.description ? `<p style="color:var(--muted); font-size:0.92rem;">${escapeHtml(entry.description)}</p>` : ''}
            ${
              entry.ai_identification_result
                ? `<details style="font-size:0.86rem; color:var(--muted);"><summary style="cursor:pointer; color:var(--sage); font-weight:600;">Saved AI Note</summary><div style="margin-top:6px;">${renderSafeMarkdown(entry.ai_identification_result)}</div></details>`
                : ''
            }
            <div class="journal-card__actions">
              <button type="button" class="btn btn-sm btn-primary" data-ask-entry="${escapeHtml(entry.id)}">Ask AI</button>
              <button type="button" class="btn btn-sm btn-secondary" data-edit-entry="${escapeHtml(entry.id)}">Edit</button>
              <button type="button" class="btn btn-sm btn-danger" data-delete-entry="${escapeHtml(entry.id)}">Delete</button>
            </div>
          </article>
        `;
      })
      .join('')}
  </div>`;

  attachImageErrorHandlers(root);
  observeRevealElements(root);

  root.querySelectorAll('[data-ask-entry]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectEntryForAi(btn.getAttribute('data-ask-entry'));
    });
  });

  root.querySelectorAll('[data-edit-entry]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = entries.find((e) => e.id === btn.getAttribute('data-edit-entry'));
      if (target) openEntryModal(target);
    });
  });

  root.querySelectorAll('[data-delete-entry]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = entries.find((e) => e.id === btn.getAttribute('data-delete-entry'));
      if (!target) return;
      if (!window.confirm(`Delete observation "${target.common_name}"? This cannot be undone.`)) return;
      try {
        await deleteJournalEntry(currentUser.id, target);
        if (selectedEntryId === target.id) {
          selectedEntryId = null;
          renderSidebarWelcome();
        }
        showToast('Journal entry deleted.', 'success');
        await reloadEntries();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

function openEntryModal(existing) {
  const speciesOptions = [
    '<option value="">Unidentified / Not linked to archive</option>',
    ...speciesList.map(
      (sp) =>
        `<option value="${escapeHtml(sp.id)}" ${existing?.species_id === sp.id ? 'selected' : ''}>${escapeHtml(sp.common_name)}${sp.scientific_name ? ` (${escapeHtml(sp.scientific_name)})` : ''}</option>`
    ),
  ].join('');

  const bodyHtml = `
    <form id="journal-modal-form" style="display:flex; flex-direction:column; gap:14px;">
      <div class="form-group">
        <label for="j-common" class="form-label">Bird Name / Observation Label</label>
        <input type="text" id="j-common" class="form-control" value="${escapeHtml(existing?.common_name || '')}" placeholder="e.g., Small brown bird near garden" required />
      </div>
      <div class="cards-grid-2">
        <div class="form-group">
          <label for="j-sci" class="form-label">Scientific Name (Optional)</label>
          <input type="text" id="j-sci" class="form-control" value="${escapeHtml(existing?.scientific_name || '')}" />
        </div>
        <div class="form-group">
          <label for="j-date" class="form-label">Observation Date</label>
          <input type="date" id="j-date" class="form-control" value="${escapeHtml(existing?.observation_date || new Date().toISOString().slice(0, 10))}" required />
        </div>
      </div>
      <div class="cards-grid-2">
        <div class="form-group">
          <label for="j-location" class="form-label">Location (Optional)</label>
          <input type="text" id="j-location" class="form-control" value="${escapeHtml(existing?.location || '')}" placeholder="e.g., Mount Apo Trail" />
        </div>
        <div class="form-group">
          <label for="j-species" class="form-label">Link Known Species (Optional)</label>
          <select id="j-species" class="form-control">${speciesOptions}</select>
        </div>
      </div>
      <div class="form-group">
        <label for="j-desc" class="form-label">Description</label>
        <textarea id="j-desc" class="form-control" rows="2">${escapeHtml(existing?.description || '')}</textarea>
      </div>
      <div class="cards-grid-2">
        <div class="form-group">
          <label for="j-traits" class="form-label">Physical Characteristics</label>
          <textarea id="j-traits" class="form-control" rows="2">${escapeHtml(existing?.physical_characteristics || '')}</textarea>
        </div>
        <div class="form-group">
          <label for="j-behavior" class="form-label">Observed Behavior</label>
          <textarea id="j-behavior" class="form-control" rows="2">${escapeHtml(existing?.behavior || '')}</textarea>
        </div>
      </div>
      <div class="form-group">
        <label for="j-notes" class="form-label">Personal Notes</label>
        <textarea id="j-notes" class="form-control" rows="2">${escapeHtml(existing?.notes || '')}</textarea>
      </div>
      <div class="form-group">
        <label for="j-status" class="form-label">Identification Status</label>
        <select id="j-status" class="form-control">
          <option value="unidentified" ${(!existing || existing.identification_status === 'unidentified') ? 'selected' : ''}>Unidentified</option>
          <option value="ai_suggested" ${existing?.identification_status === 'ai_suggested' ? 'selected' : ''}>AI Suggested</option>
          <option value="user_confirmed" ${existing?.identification_status === 'user_confirmed' ? 'selected' : ''}>Confirmed by Me</option>
        </select>
      </div>
      <div class="form-group">
        <label for="j-photo" class="form-label">Bird Photograph (JPG, PNG, WEBP up to 5 MB)</label>
        ${renderFileUploadControl({
          id: 'j-photo',
          accept: '.jpg,.jpeg,.png,.webp',
          buttonLabel: 'Choose file',
          initialFileName: existing?.image_path ? 'Current sighting photo attached' : 'No file chosen',
          ariaLabel: 'Upload bird photograph',
        })}
        <div id="j-photo-preview" class="journal-attachment-preview" style="display:none; margin-top:8px;"></div>
        <p id="j-photo-error" class="form-error" style="display:none; margin-top:6px;"></p>
      </div>
      <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:6px;">
        <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
        <button type="submit" id="j-save-btn" class="btn btn-primary">${existing ? 'Save Changes' : 'Save Observation'}</button>
      </div>
    </form>
  `;

  openModal({
    title: existing ? 'Edit Observation' : 'Add Bird Observation',
    bodyHtml,
  });

  const photoInput = document.getElementById('j-photo');
  const photoAttachBtn = document.getElementById('j-photo-attach-btn');
  const photoPreview = document.getElementById('j-photo-preview');
  const photoStatusHint = document.getElementById('j-photo-status-hint');
  const photoErrorEl = document.getElementById('j-photo-error');
  let selectedPhotoFile = null;
  let selectedPhotoUrl = null;

  const clearSelectedPhoto = () => {
    if (selectedPhotoUrl) {
      URL.revokeObjectURL(selectedPhotoUrl);
      selectedPhotoUrl = null;
    }
    selectedPhotoFile = null;
    if (photoInput) photoInput.value = '';
    if (photoPreview) {
      photoPreview.style.display = 'none';
      photoPreview.innerHTML = '';
    }
    if (photoStatusHint) {
      photoStatusHint.textContent = existing?.image_path ? 'Current sighting photo attached' : 'No file chosen';
    }
  };

  const { setFileName } = bindFileUploadControl('j-photo', {
    fallbackText: existing?.image_path ? 'Current sighting photo attached' : 'No file chosen',
    onFileChange: (file) => {
      if (!file) {
        clearSelectedPhoto();
        return;
      }
      const check = validateUploadFile(file, { allowDocuments: false });
      if (!check.valid) {
        if (photoErrorEl) {
          photoErrorEl.textContent = check.error;
          photoErrorEl.style.display = 'block';
        }
        showToast(check.error, 'error');
        if (photoInput) photoInput.value = '';
        setFileName(existing?.image_path ? 'Current sighting photo attached' : 'No file chosen', false);
        clearSelectedPhoto();
        return;
      }
      if (photoErrorEl) {
        photoErrorEl.style.display = 'none';
        photoErrorEl.textContent = '';
      }
      if (selectedPhotoUrl) URL.revokeObjectURL(selectedPhotoUrl);
      selectedPhotoFile = file;
      selectedPhotoUrl = URL.createObjectURL(file);
      if (photoPreview) {
        photoPreview.style.display = 'flex';
        photoPreview.innerHTML = `
          <div class="journal-attachment-preview__info">
            <img src="${selectedPhotoUrl}" alt="Selected bird preview" class="journal-attachment-preview__thumb" />
            <div class="journal-attachment-preview__text">
              <span class="journal-attachment-preview__name">${escapeHtml(file.name)}</span>
              <span class="journal-attachment-preview__meta">${escapeHtml(formatFileSizeLabel(file.size))} &middot; Image</span>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" id="j-photo-remove-btn">Remove</button>
        `;
        photoPreview.querySelector('#j-photo-remove-btn')?.addEventListener('click', () => {
          clearSelectedPhoto();
          setFileName(existing?.image_path ? 'Current sighting photo attached' : 'No file chosen', false);
        });
      }
    },
  });

  document.getElementById('journal-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById('j-save-btn');
    const photoFile = selectedPhotoFile || photoInput?.files?.[0] || null;

    if (photoFile) {
      const check = validateUploadFile(photoFile, { allowDocuments: false });
      if (!check.valid) {
        if (photoErrorEl) {
          photoErrorEl.textContent = check.error;
          photoErrorEl.style.display = 'block';
        }
        showToast(check.error, 'error');
        return;
      }
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      let imagePath = existing?.image_path || null;
      if (photoFile) {
        imagePath = await uploadJournalImage(currentUser.id, photoFile);
      }

      const payload = {
        common_name: document.getElementById('j-common').value.trim() || 'Unidentified Bird',
        scientific_name: document.getElementById('j-sci').value.trim() || null,
        observation_date: document.getElementById('j-date').value,
        location: document.getElementById('j-location').value.trim() || null,
        species_id: document.getElementById('j-species').value || null,
        description: document.getElementById('j-desc').value.trim() || null,
        physical_characteristics: document.getElementById('j-traits').value.trim() || null,
        behavior: document.getElementById('j-behavior').value.trim() || null,
        notes: document.getElementById('j-notes').value.trim() || null,
        identification_status: document.getElementById('j-status').value,
        image_path: imagePath,
      };

      if (existing) {
        await updateJournalEntry(currentUser.id, existing.id, payload);
        showToast('Observation updated.', 'success');
      } else {
        await createJournalEntry(currentUser.id, payload);
        showToast('Observation saved to your Bird Journal.', 'success');
      }
      if (selectedPhotoUrl) {
        URL.revokeObjectURL(selectedPhotoUrl);
        selectedPhotoUrl = null;
      }
      closeModal();
      await reloadEntries();
    } catch (err) {
      showToast(err.message, 'error');
      saveBtn.disabled = false;
      saveBtn.textContent = existing ? 'Save Changes' : 'Save Observation';
    }
  });
}

function selectEntryForAi(entryId) {
  selectedEntryId = entryId;
  activeJournalConvId = null;
  lastAiText = '';
  document.getElementById('journal-ai-save-bar').style.display = 'none';
  const entry = entries.find((e) => e.id === entryId);
  document.getElementById('journal-ai-context-label').textContent = entry
    ? `Observation: ${entry.common_name}`
    : 'Select an observation or ask freely';

  const layout = document.getElementById('journal-layout');
  const sidebar = document.getElementById('journal-ai-sidebar');
  layout.classList.remove('is-ai-collapsed');
  if (window.innerWidth <= 1024) sidebar.classList.add('is-mobile-open');

  renderSidebarWelcome(entry);
  renderEntries();
}

function syncJournalSuggestionsVisibility() {
  const sugEl = document.getElementById('journal-ai-suggestions');
  const input = document.getElementById('journal-ai-input');
  if (!sugEl || !input) return;
  sugEl.hidden = !shouldShowStarterSuggestions({
    isConversationOpen: true,
    hasFocusedInput: hasFocusedJournalInput,
    hasPlacedQuestion: hasAskedJournalAi,
    inputValue: input.value,
  });
}

function renderSidebarWelcome(entry = null) {
  const msgEl = document.getElementById('journal-ai-messages');
  const sugEl = document.getElementById('journal-ai-suggestions');
  const prompts = (entry ? ENTRY_SUGGESTIONS : GENERAL_SUGGESTIONS).slice(0, 3);

  hasAskedJournalAi = false;
  hasFocusedJournalInput = false;
  msgEl.innerHTML = '';
  const intro = entry
    ? `Hi! Let's look at **${entry.common_name}** (${entry.observation_date}). Ask about its features, lookalikes, or possible species matches — or click below for ideas.`
    : `Hi there! I'm **Birdie**. Select **Ask AI** on any sighting card, or click the message box below for ideas.`;

  const bubble = document.createElement('div');
  bubble.className = 'ai-msg ai-msg--assistant';
  bubble.innerHTML = `<div class="ai-msg__content">${renderSafeMarkdown(intro)}</div>`;
  msgEl.appendChild(bubble);

  sugEl.innerHTML = prompts
    .map((p) => `<button type="button" class="ai-suggestion-btn" data-j-sug="${escapeHtml(p)}">${escapeHtml(p)}</button>`)
    .join('');

  sugEl.querySelectorAll('[data-j-sug]').forEach((btn) => {
    btn.addEventListener('click', () => askJournalAi(btn.getAttribute('data-j-sug')));
  });
  syncJournalSuggestionsVisibility();
}

function clearPendingAiAttachment() {
  if (pendingAiPreviewUrl) {
    URL.revokeObjectURL(pendingAiPreviewUrl);
    pendingAiPreviewUrl = null;
  }
  pendingAiFile = null;
  const preview = document.getElementById('journal-ai-attachment');
  if (preview) {
    preview.style.display = 'none';
    preview.innerHTML = '';
  }
}

function setPendingAiAttachment(file, validation) {
  clearPendingAiAttachment();
  pendingAiFile = file;
  const preview = document.getElementById('journal-ai-attachment');
  if (!preview) return;

  const isImg = validation.kind === 'image';
  if (isImg) {
    pendingAiPreviewUrl = URL.createObjectURL(file);
  }

  const sizeLabel = formatFileSizeLabel(file.size);
  const thumbHtml = isImg
    ? `<img src="${pendingAiPreviewUrl}" alt="Attachment preview" class="journal-attachment-preview__thumb" />`
    : `<span class="journal-attachment-preview__doc">${escapeHtml(validation.extension || 'FILE')}</span>`;

  preview.style.display = 'flex';
  preview.innerHTML = `
    <div class="journal-attachment-preview__info">
      ${thumbHtml}
      <div class="journal-attachment-preview__text">
        <span class="journal-attachment-preview__name">${escapeHtml(file.name)}</span>
        <span class="journal-attachment-preview__meta">${escapeHtml(sizeLabel)}${isImg ? ' · Image' : ' · Document'}</span>
      </div>
    </div>
    <button type="button" class="btn btn-sm btn-ghost" id="journal-ai-remove-attach">Remove</button>
  `;
  preview.querySelector('#journal-ai-remove-attach')?.addEventListener('click', clearPendingAiAttachment);
}

async function askJournalAi(rawPrompt) {
  const text = String(rawPrompt || '').trim();
  const fileSnapshot = pendingAiFile;
  if ((!text && !fileSnapshot) || isStreaming) return;

  const msgEl = document.getElementById('journal-ai-messages');
  const input = document.getElementById('journal-ai-input');
  const sendBtn = document.getElementById('journal-ai-send');
  const stopBtn = document.getElementById('journal-ai-stop');
  const attachBtn = document.getElementById('journal-ai-attach-btn');
  const saveBar = document.getElementById('journal-ai-save-bar');

  hasAskedJournalAi = true;
  syncJournalSuggestionsVisibility();
  clearActiveFollowUps(msgEl);

  const userDiv = document.createElement('div');
  userDiv.className = 'ai-msg ai-msg--user';
  userDiv.innerHTML = `
    <div class="ai-msg__content"><p>${escapeHtml(text || `Analyze attached file: ${fileSnapshot.name}`)}</p></div>
    ${fileSnapshot ? `<div class="ai-msg__meta">Attached: ${escapeHtml(fileSnapshot.name)}</div>` : ''}
  `;
  msgEl.appendChild(userDiv);
  input.value = '';
  clearPendingAiAttachment();

  const aiDiv = document.createElement('div');
  aiDiv.className = 'ai-msg ai-msg--assistant';
  aiDiv.innerHTML = '<div class="ai-msg__content"><p><em>Analyzing observation…</em></p></div><div class="ai-msg__meta">Birdie AI</div>';
  msgEl.appendChild(aiDiv);
  msgEl.scrollTop = msgEl.scrollHeight;

  lastAiText = '';
  saveBar.style.display = 'none';

  let uploadedAttachment = null;
  const runRequest = async (retry = false) => {
    const contentDiv = aiDiv.querySelector('.ai-msg__content');
    const metaDiv = aiDiv.querySelector('.ai-msg__meta');

    lastAiText = '';
    saveBar.style.display = 'none';
    isStreaming = true;
    sendBtn.style.display = 'none';
    stopBtn.style.display = 'inline-flex';
    input.disabled = true;
    if (attachBtn) attachBtn.disabled = true;
    activeController = new AbortController();

    const showRetryError = (errMsg) => {
      metaDiv.textContent = 'Request failed';
      contentDiv.innerHTML = `
        <div class="ai-msg__error-wrap">
          <p class="ai-msg__error-text">${escapeHtml(errMsg || 'Unable to analyze your observation right now.')}</p>
          <button type="button" class="ai-retry-btn">Retry</button>
        </div>
      `;
      contentDiv.querySelector('.ai-retry-btn')?.addEventListener('click', () => {
        if (isStreaming) return;
        runRequest(true);
      });
      msgEl.scrollTop = msgEl.scrollHeight;
    };

    try {
      if (fileSnapshot && !uploadedAttachment) {
        contentDiv.innerHTML = '<p><em>Optimizing &amp; uploading attachment…</em></p>';
        uploadedAttachment = await uploadAiAttachment(currentUser.id, fileSnapshot);
      }

      if (uploadedAttachment?.kind === 'image') {
        contentDiv.innerHTML = '<p><em>Analyzing bird photograph with Gemini Vision…</em></p>';
        metaDiv.textContent = 'Gemini Vision · Bird ID';
        const idRes = await identifyBirdImage({
          attachment: uploadedAttachment,
          question: text,
          conversationId: activeJournalConvId,
          contextType: selectedEntryId ? 'journal' : 'bird_identification',
          journalEntryId: selectedEntryId,
          retry,
          signal: activeController.signal,
        });

        if (idRes?.aborted) {
          metaDiv.textContent = 'Identification stopped';
          contentDiv.innerHTML = '<p><em>Photo analysis cancelled.</em></p>';
          return;
        }

        if (idRes?.conversationId) activeJournalConvId = idRes.conversationId;
        lastAiText = idRes?.assistantMarkdown || '';
        contentDiv.innerHTML = renderSafeMarkdown(lastAiText);
        if (selectedEntryId && lastAiText) {
          saveBar.style.display = 'block';
        }
        metaDiv.textContent = idRes?.groundedCount
          ? 'Verified against Bantay Ibon species database · Gemini Vision'
          : 'AI ornithological analysis · Gemini Vision';
        renderBirdieMessageExtras(
          aiDiv,
          {
            identification: idRes?.identification,
            speciesCards: idRes?.speciesCards,
            followUps: idRes?.followUps,
            actions: idRes?.actions,
          },
          (followUp) => askJournalAi(followUp)
        );
        msgEl.scrollTop = msgEl.scrollHeight;
        return;
      }

      contentDiv.innerHTML = '<p><em>Analyzing observation…</em></p>';
      metaDiv.textContent = 'Birdie AI';
      const res = await streamGeminiChat({
        message: text || `Please analyze the attached file (${uploadedAttachment?.name || 'attachment'}).`,
        conversationId: activeJournalConvId,
        contextType: selectedEntryId ? 'journal' : 'general',
        journalEntryId: selectedEntryId,
        attachment: uploadedAttachment,
        retry,
        signal: activeController.signal,
        onMeta: (m) => {
          if (m?.conversationId) activeJournalConvId = m.conversationId;
        },
        onToken: (chunk) => {
          lastAiText += chunk;
          contentDiv.innerHTML = renderSafeMarkdown(lastAiText);
          msgEl.scrollTop = msgEl.scrollHeight;
        },
        onDone: (m) => {
          if (m?.conversationId) activeJournalConvId = m.conversationId;
          if (selectedEntryId && lastAiText) {
            saveBar.style.display = 'block';
          }
          metaDiv.textContent = 'Birdie AI';
          renderBirdieMessageExtras(aiDiv, m, (followUp) => askJournalAi(followUp));
          msgEl.scrollTop = msgEl.scrollHeight;
        },
        onError: (err) => {
          showRetryError(err?.message);
        },
      });
      if (res?.aborted) {
        metaDiv.textContent = 'Generation stopped (incomplete)';
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        showRetryError(err?.message);
      }
    } finally {
      isStreaming = false;
      activeController = null;
      sendBtn.style.display = 'inline-flex';
      stopBtn.style.display = 'none';
      input.disabled = false;
      if (attachBtn) attachBtn.disabled = false;
    }
  };

  await runRequest(false);
}

initBirdJournal();
