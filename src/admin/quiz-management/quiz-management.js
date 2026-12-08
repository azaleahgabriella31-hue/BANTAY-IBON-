import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import {
  applySpeciesToQuizOptions,
  buildQuizQuestionSavePayload,
  filterAdminQuizQuestions,
  pickRandomOptionIndex,
} from '../../shared/js/utils/admin-logic.js';
import {
  adminListQuizQuestions,
  adminListSpeciesOptions,
  adminSaveQuizQuestion,
  adminDeleteQuizQuestion,
  adminSaveTableRow,
} from '../../shared/js/services/admin-service.js';
import { openModal, closeModal } from '../../shared/js/components/modal.js';
import { mountSpeciesDropdown } from '../../shared/js/components/species-dropdown.js';
import { showToast } from '../../shared/js/components/toast.js';

let questions = [];
let diffFilter = 'all';
let activeFilter = 'all';
let searchTerm = '';

mountAdminShell('quiz-management', async (mainEl) => {
  await loadAndRender(mainEl);
});

async function loadAndRender(mainEl) {
  mainEl.innerHTML = '<div class="skeleton-card" style="height:260px;"></div>';
  const { data, error } = await adminListQuizQuestions();
  questions = data || [];

  const activeCount = questions.filter((q) => q.is_active).length;

  mainEl.innerHTML = `
    <header class="admin-header">
      <div class="admin-header__titles">
        <h1>Quiz Management</h1>
        <p class="admin-header__subtitle">
          Author and organize multiple-choice and true/false questions with verified answer keys across Easy, Medium, and Hard tiers.
        </p>
        <div class="admin-meta-summary tabular-nums">
          <span>${questions.length} total questions</span>
          <span aria-hidden="true">·</span>
          <span>${activeCount} active</span>
          <span aria-hidden="true">·</span>
          <span>${questions.length - activeCount} inactive</span>
        </div>
      </div>
      <div class="admin-header__actions">
        <button type="button" id="add-question-btn" class="btn btn-primary btn-sm">+ Add Question</button>
      </div>
    </header>

    ${error ? `<div class="form-error" style="margin-bottom:16px;">${escapeHtml(error)}</div>` : ''}

    <div class="admin-toolbar">
      <div class="admin-toolbar__search">
        <input
          type="search"
          id="quiz-search-input"
          class="form-control"
          placeholder="Search quiz questions..."
          aria-label="Search quiz questions"
          value="${escapeHtml(searchTerm)}"
        />
      </div>
      <select id="quiz-diff-filter" class="form-control" style="width:auto; min-width:170px;" aria-label="Filter by difficulty">
        <option value="all" ${diffFilter === 'all' ? 'selected' : ''}>All Difficulties</option>
        <option value="easy" ${diffFilter === 'easy' ? 'selected' : ''}>Easy</option>
        <option value="medium" ${diffFilter === 'medium' ? 'selected' : ''}>Medium</option>
        <option value="hard" ${diffFilter === 'hard' ? 'selected' : ''}>Hard</option>
      </select>
      <div class="filter-bar" role="group" aria-label="Filter by question status">
        ${[
          { key: 'all', label: 'All' },
          { key: 'active', label: 'Active' },
          { key: 'inactive', label: 'Inactive' },
        ]
          .map(
            (tab) => `
          <button type="button" class="filter-btn ${activeFilter === tab.key ? 'is-active' : ''}" data-active-filter="${tab.key}">
            ${tab.label}
          </button>
        `
          )
          .join('')}
      </div>
    </div>

    <div id="quiz-table-host"></div>
  `;

  document.getElementById('add-question-btn')?.addEventListener('click', () => {
    openQuestionModal(null, mainEl);
  });

  document.getElementById('quiz-search-input')?.addEventListener('input', (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderTable(mainEl);
  });

  document.getElementById('quiz-diff-filter')?.addEventListener('change', (e) => {
    diffFilter = e.target.value;
    renderTable(mainEl);
  });

  mainEl.querySelectorAll('[data-active-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.getAttribute('data-active-filter') || 'all';
      mainEl.querySelectorAll('[data-active-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderTable(mainEl);
    });
  });

  renderTable(mainEl);
}

function renderTable(mainEl) {
  const host = document.getElementById('quiz-table-host');
  if (!host) return;

  const filtered = filterAdminQuizQuestions(questions, { searchTerm, diffFilter, activeFilter });

  if (filtered.length === 0) {
    host.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">${questions.length === 0 ? 'No Quiz Questions Yet' : 'No Matching Questions'}</h2>
        <p class="empty-state__desc">Create Easy, Medium, or Hard questions backed by Supabase answer keys.</p>
      </div>
    `;
    return;
  }

  host.innerHTML = `
    <div class="table-wrap">
      <table class="atlas-table">
        <thead>
          <tr>
            <th>Question</th>
            <th>Related Species</th>
            <th>Type</th>
            <th>Difficulty</th>
            <th>Options</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((q) => {
              const typeLabel = q.question_type === 'true_false' ? 'True / False' : 'Multiple Choice';
              const shortTitle = String(q.question_text || 'Question').slice(0, 40);
              const speciesCell = q.species_name
                ? `<span class="quiz-species-name">${escapeHtml(q.species_name)}</span>`
                : '<span class="quiz-species-general">General</span>';
              return `
                <tr>
                  <td style="max-width:340px; color:var(--adm-ivory); font-weight:500;">${escapeHtml(q.question_text)}</td>
                  <td>${speciesCell}</td>
                  <td>${escapeHtml(typeLabel)}</td>
                  <td style="text-transform:capitalize;">${escapeHtml(q.difficulty || 'easy')}</td>
                  <td class="tabular-nums">${(q.options || []).length}</td>
                  <td>
                    <span class="status-label ${q.is_active ? 'status-label--lc' : 'status-label--neutral'}">
                      ${q.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <div class="table-actions">
                      <button type="button" class="btn btn-sm btn-ghost" data-edit-q="${escapeHtml(q.id)}" aria-label="Edit question: ${escapeHtml(shortTitle)}">Edit</button>
                      <button type="button" class="btn btn-sm btn-secondary" data-toggle-q="${escapeHtml(q.id)}" aria-label="${q.is_active ? 'Deactivate' : 'Activate'} question: ${escapeHtml(shortTitle)}">
                        ${q.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button type="button" class="btn btn-sm btn-danger" data-delete-q="${escapeHtml(q.id)}" aria-label="Delete question: ${escapeHtml(shortTitle)}">Delete</button>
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

  host.querySelectorAll('[data-edit-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = questions.find((r) => r.id === btn.getAttribute('data-edit-q'));
      if (q) openQuestionModal(q, mainEl);
    });
  });

  host.querySelectorAll('[data-toggle-q]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const q = questions.find((r) => r.id === btn.getAttribute('data-toggle-q'));
      if (!q) return;
      btn.disabled = true;
      try {
        await adminSaveTableRow('quiz_questions', q.id, { is_active: !q.is_active });
        showToast(q.is_active ? 'Question deactivated.' : 'Question activated.', 'success');
        await loadAndRender(mainEl);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
      }
    });
  });

  host.querySelectorAll('[data-delete-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = questions.find((r) => r.id === btn.getAttribute('data-delete-q'));
      if (!q) return;
      openModal({
        title: 'Delete Quiz Question',
        bodyHtml: `
          <p>Delete this quiz question and its options? Existing attempt history linked to this question may prevent deletion if referenced.</p>
          <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px;">
            <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
            <button type="button" id="confirm-del-q" class="btn btn-danger">Delete Question</button>
          </div>
        `,
      });
      document.getElementById('confirm-del-q')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        try {
          await adminDeleteQuizQuestion(q.id);
          closeModal();
          showToast('Quiz question deleted.', 'success');
          await loadAndRender(mainEl);
        } catch (err) {
          showToast(err.message, 'error');
          e.currentTarget.disabled = false;
        }
      });
    });
  });
}

function openQuestionModal(existing, mainEl) {
  const initialType = existing?.question_type === 'true_false' ? 'true_false' : 'multiple_choice';
  const existingCorrectId = existing?.answer_key?.correct_option_id || null;
  let draftOptions = existing?.options?.length
    ? existing.options.map((o) => ({ text: o.option_text, isCorrect: o.id === existingCorrectId }))
    : [
        { text: '', isCorrect: true },
        { text: '', isCorrect: false },
        { text: '', isCorrect: false },
        { text: '', isCorrect: false },
      ];

  let speciesDropdown = null;

  openModal({
    title: existing ? 'Edit Quiz Question' : 'Add Quiz Question',
    onClose: () => {
      speciesDropdown?.destroy();
    },
    bodyHtml: `
      <form id="quiz-crud-form" style="display:flex; flex-direction:column; gap:14px;">
        <div class="form-group">
          <label class="form-label" for="q-text">Question Prompt *</label>
          <textarea id="q-text" class="form-control" required>${escapeHtml(existing?.question_text || '')}</textarea>
        </div>

        <div class="quiz-modal-grid">
          <div class="form-group">
            <label class="form-label" for="q-type">Question Type *</label>
            <select id="q-type" class="form-control">
              <option value="multiple_choice" ${initialType === 'multiple_choice' ? 'selected' : ''}>Multiple Choice</option>
              <option value="true_false" ${initialType === 'true_false' ? 'selected' : ''}>True or False</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="q-diff">Difficulty *</label>
            <select id="q-diff" class="form-control">
              <option value="easy" ${(existing?.difficulty || 'easy') === 'easy' ? 'selected' : ''}>Easy</option>
              <option value="medium" ${existing?.difficulty === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="hard" ${existing?.difficulty === 'hard' ? 'selected' : ''}>Hard</option>
            </select>
          </div>
        </div>

        <div id="q-species-host"></div>

        <div class="form-group">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <label class="form-label">Answer Options &amp; Correct Answer Key *</label>
            <button type="button" id="add-opt-btn" class="btn btn-sm btn-ghost">+ Add Option</button>
          </div>
          <div id="q-species-option-banner" aria-live="polite"></div>
          <div id="quiz-options-editor" class="quiz-options-stack"></div>
          <span class="form-hint">Select the radio button next to the correct answer stored in quiz_answer_keys.</span>
        </div>

        <div class="form-group">
          <label class="form-label" for="q-explanation">Answer Explanation / Rationale</label>
          <textarea id="q-explanation" rows="4" class="form-control" placeholder="Explain why the correct answer is right...">${escapeHtml(existing?.explanation || '')}</textarea>
          <span class="form-hint">Displayed to users when reviewing completed quiz session results.</span>
        </div>

        <div class="form-group">
          <div class="admin-toggle-card">
            <div class="admin-toggle-card__meta">
              <strong>Active Status</strong>
              <span>When active, this question is included in public quiz sessions.</span>
            </div>
            <label class="admin-switch">
              <input type="checkbox" id="q-active" ${existing?.is_active !== false ? 'checked' : ''} />
              <span class="admin-switch__slider"></span>
            </label>
          </div>
        </div>

        <div id="q-form-error" class="form-error" style="display:none;"></div>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>
          <button type="submit" id="q-save-btn" class="btn btn-primary">${existing ? 'Save Question' : 'Create Question'}</button>
        </div>
      </form>
    `,
  });

  const typeSelect = document.getElementById('q-type');
  const addOptBtn = document.getElementById('add-opt-btn');
  const optionsHost = document.getElementById('quiz-options-editor');
  const bannerHost = document.getElementById('q-species-option-banner');

  let lastAutoInsertIdx = null;
  let pendingOverwrite = null;
  let autoInsertNotice = null;

  const renderOptionBanner = () => {
    if (!bannerHost) return;
    if (pendingOverwrite) {
      const optNum = pendingOverwrite.targetIndex + 1;
      bannerHost.innerHTML = `
        <div class="quiz-overwrite-confirm" role="alert">
          <div class="quiz-overwrite-confirm__text">
            <strong>Overwrite Option ${optNum}?</strong>
            <span>
              Option ${optNum} already has text (&ldquo;${escapeHtml(pendingOverwrite.existingText)}&rdquo;).
              Replace it with &ldquo;${escapeHtml(pendingOverwrite.speciesName)}&rdquo; and mark Option ${optNum} as the correct answer?
            </span>
          </div>
          <div class="quiz-overwrite-confirm__actions">
            <button type="button" id="confirm-species-overwrite-btn" class="btn btn-sm btn-primary">
              Replace Option ${optNum}
            </button>
            <button type="button" id="cancel-species-overwrite-btn" class="btn btn-sm btn-ghost">
              Keep Existing Text
            </button>
          </div>
        </div>
      `;

      document.getElementById('confirm-species-overwrite-btn')?.addEventListener('click', () => {
        if (!pendingOverwrite) return;
        const confirmed = applySpeciesToQuizOptions(
          draftOptions,
          pendingOverwrite.speciesName,
          pendingOverwrite.targetIndex,
          { confirmed: true }
        );
        if (confirmed.status === 'applied') {
          draftOptions = confirmed.options;
          lastAutoInsertIdx = pendingOverwrite.targetIndex;
          autoInsertNotice = {
            speciesName: pendingOverwrite.speciesName,
            targetIndex: pendingOverwrite.targetIndex,
          };
        }
        pendingOverwrite = null;
        renderOptionsEditor();
        renderOptionBanner();
      });

      document.getElementById('cancel-species-overwrite-btn')?.addEventListener('click', () => {
        pendingOverwrite = null;
        renderOptionBanner();
      });
      return;
    }

    if (autoInsertNotice) {
      const optNum = autoInsertNotice.targetIndex + 1;
      bannerHost.innerHTML = `
        <div class="quiz-auto-insert-note">
          Inserted <strong>${escapeHtml(autoInsertNotice.speciesName)}</strong> into Option ${optNum} and marked it as the correct answer.
        </div>
      `;
      return;
    }

    bannerHost.innerHTML = '';
  };

  const renderOptionsEditor = () => {
    const isTf = typeSelect.value === 'true_false';
    addOptBtn.style.display = isTf ? 'none' : 'inline-flex';
    if (isTf) {
      const trueCorrect = draftOptions[0]?.isCorrect ?? true;
      draftOptions = [
        { text: 'True', isCorrect: trueCorrect },
        { text: 'False', isCorrect: !trueCorrect },
      ];
    }

    optionsHost.innerHTML = draftOptions
      .map(
        (opt, idx) => `
        <div class="quiz-option-row ${autoInsertNotice && autoInsertNotice.targetIndex === idx ? 'is-species-highlighted' : ''}">
          <input type="radio" name="correct-opt-idx" value="${idx}" ${opt.isCorrect ? 'checked' : ''} aria-label="Mark option ${idx + 1} correct" />
          <input type="text" class="form-control" data-opt-input="${idx}" value="${escapeHtml(opt.text)}" placeholder="Option ${idx + 1}" ${isTf ? 'readonly' : 'required'} />
          ${
            !isTf && draftOptions.length > 2
              ? `<button type="button" class="btn btn-sm btn-ghost" data-remove-opt="${idx}">Remove</button>`
              : ''
          }
        </div>
      `
      )
      .join('');

    optionsHost.querySelectorAll('[data-opt-input]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = Number(inp.getAttribute('data-opt-input'));
        draftOptions[i].text = inp.value;
      });
    });

    optionsHost.querySelectorAll('input[name="correct-opt-idx"]').forEach((rad) => {
      rad.addEventListener('change', () => {
        const idx = Number(rad.value);
        draftOptions = draftOptions.map((o, i) => ({ ...o, isCorrect: i === idx }));
      });
    });

    optionsHost.querySelectorAll('[data-remove-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-remove-opt'));
        draftOptions.splice(idx, 1);
        if (!draftOptions.some((o) => o.isCorrect) && draftOptions.length > 0) {
          draftOptions[0].isCorrect = true;
        }
        pendingOverwrite = null;
        autoInsertNotice = null;
        lastAutoInsertIdx = null;
        renderOptionsEditor();
        renderOptionBanner();
      });
    });
  };

  speciesDropdown = mountSpeciesDropdown({
    container: document.getElementById('q-species-host'),
    id: 'q-species',
    label: 'Related Species (Optional)',
    placeholder: 'Search and select a species...',
    initialSpeciesId: existing?.species_id || null,
    fetchSpecies: adminListSpeciesOptions,
    onChange: (newSpeciesId, selectedSpecies, { previousId } = {}) => {
      if (!newSpeciesId || !selectedSpecies) {
        pendingOverwrite = null;
        autoInsertNotice = null;
        renderOptionBanner();
        return;
      }

      if (String(newSpeciesId) === String(previousId || '')) {
        return;
      }

      if (typeSelect.value !== 'multiple_choice') {
        pendingOverwrite = null;
        autoInsertNotice = null;
        renderOptionBanner();
        return;
      }

      const speciesName = String(selectedSpecies.common_name || '').trim();
      if (!speciesName) return;

      const targetIdx = pickRandomOptionIndex(draftOptions.length, { previousIndex: lastAutoInsertIdx });
      const result = applySpeciesToQuizOptions(draftOptions, speciesName, targetIdx, { confirmed: false });

      if (result.status === 'applied') {
        draftOptions = result.options;
        lastAutoInsertIdx = targetIdx;
        pendingOverwrite = null;
        autoInsertNotice = { speciesName, targetIndex: targetIdx };
        renderOptionsEditor();
        renderOptionBanner();
      } else if (result.status === 'needs_confirmation') {
        pendingOverwrite = {
          speciesName,
          targetIndex: targetIdx,
          existingText: result.existingText,
        };
        autoInsertNotice = null;
        renderOptionBanner();
      }
    },
  });

  typeSelect.addEventListener('change', () => {
    if (typeSelect.value === 'multiple_choice' && draftOptions.length === 2 && draftOptions[0].text === 'True') {
      draftOptions = [
        { text: '', isCorrect: true },
        { text: '', isCorrect: false },
        { text: '', isCorrect: false },
        { text: '', isCorrect: false },
      ];
    }
    pendingOverwrite = null;
    autoInsertNotice = null;
    lastAutoInsertIdx = null;
    renderOptionsEditor();
    renderOptionBanner();
  });

  addOptBtn.addEventListener('click', () => {
    draftOptions.push({ text: '', isCorrect: false });
    renderOptionsEditor();
  });

  renderOptionsEditor();
  renderOptionBanner();

  document.getElementById('quiz-crud-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('q-form-error');
    const saveBtn = document.getElementById('q-save-btn');
    errEl.style.display = 'none';

    const nonEmptyOptions = draftOptions
      .map((o) => ({ text: o.text.trim(), isCorrect: o.isCorrect }))
      .filter((o) => o.text.length > 0);
    if (nonEmptyOptions.length < 2) {
      errEl.textContent = 'Please provide at least two non-empty answer options.';
      errEl.style.display = 'block';
      return;
    }

    const correctIdx = Math.max(0, nonEmptyOptions.findIndex((o) => o.isCorrect));
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      await adminSaveQuizQuestion({
        id: existing?.id || null,
        questionPayload: buildQuizQuestionSavePayload({
          questionText: document.getElementById('q-text').value,
          questionType: typeSelect.value,
          difficulty: document.getElementById('q-diff').value,
          speciesId: speciesDropdown?.getSelectedId() || null,
          isActive: document.getElementById('q-active').checked,
          explanation: document.getElementById('q-explanation').value,
        }),
        optionsList: nonEmptyOptions.map((o) => o.text),
        correctIndex: correctIdx,
      });
      closeModal();
      showToast(existing ? 'Quiz question updated.' : 'Quiz question created.', 'success');
      await loadAndRender(mainEl);
    } catch (err) {
      errEl.textContent = err.message || 'Unable to save quiz question.';
      errEl.style.display = 'block';
      saveBtn.disabled = false;
      saveBtn.textContent = existing ? 'Save Question' : 'Create Question';
    }
  });
}
