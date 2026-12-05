import { escapeHtml } from '../utils/pure-logic.js';

export function renderFileUploadControl({
  id,
  accept = '.jpg,.jpeg,.png,.webp',
  buttonId = '',
  nameId = '',
  buttonLabel = 'Choose file',
  initialFileName = 'No file chosen',
  ariaLabel = '',
} = {}) {
  const safeId = escapeHtml(id);
  const safeNameId = escapeHtml(nameId || `${id}-name`);
  const safeBtnIdAttr = buttonId ? `id="${escapeHtml(buttonId)}"` : '';
  const hasInitialFile =
    Boolean(initialFileName) && initialFileName !== 'No file chosen';

  return `
    <div class="atlas-file-upload" data-file-upload="${safeId}">
      <button type="button" ${safeBtnIdAttr} class="atlas-file-upload__btn" data-file-upload-btn>
        ${escapeHtml(buttonLabel)}
      </button>
      <span class="atlas-file-upload__name ${hasInitialFile ? 'is-selected' : ''}" id="${safeNameId}" data-file-upload-name>
        ${escapeHtml(initialFileName || 'No file chosen')}
      </span>
      <input
        type="file"
        id="${safeId}"
        accept="${escapeHtml(accept)}"
        class="sr-only"
        ${ariaLabel ? `aria-label="${escapeHtml(ariaLabel)}"` : ''}
      />
    </div>
  `;
}

export function bindFileUploadControl(inputId, { fallbackText = 'No file chosen', onFileChange } = {}) {
  const input = document.getElementById(inputId);
  if (!input) {
    return {
      setFileName: () => {},
    };
  }

  const wrapper = input.closest('[data-file-upload]');
  const nameEl = wrapper?.querySelector('[data-file-upload-name]');

  const setFileName = (label, isSelected = false) => {
    if (!nameEl) return;
    nameEl.textContent = label || fallbackText;
    nameEl.classList.toggle('is-selected', Boolean(isSelected));
  };

  if (wrapper && !wrapper.dataset.fileUploadBound) {
    wrapper.dataset.fileUploadBound = 'true';

    wrapper.addEventListener('click', (e) => {
      if (e.target === input) return;
      input.click();
    });

    wrapper.addEventListener('dragover', (e) => {
      e.preventDefault();
      wrapper.classList.add('is-dragover');
    });

    wrapper.addEventListener('dragleave', (e) => {
      if (!wrapper.contains(e.relatedTarget)) {
        wrapper.classList.remove('is-dragover');
      }
    });

    wrapper.addEventListener('drop', (e) => {
      e.preventDefault();
      wrapper.classList.remove('is-dragover');
      const droppedFiles = e.dataTransfer?.files;
      if (!droppedFiles || droppedFiles.length === 0) return;

      try {
        const dt = new DataTransfer();
        dt.items.add(droppedFiles[0]);
        input.files = dt.files;
      } catch {
        // Fallback when DataTransfer constructor is unavailable.
      }
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  input.addEventListener('change', () => {
    const file = input.files?.[0] || null;
    if (file) {
      setFileName(file.name, true);
    } else {
      setFileName(fallbackText, false);
    }
    if (typeof onFileChange === 'function') {
      onFileChange(file, { setFileName });
    }
  });

  return { setFileName };
}
