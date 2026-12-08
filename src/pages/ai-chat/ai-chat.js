import { initPublicPage } from '../../shared/js/app-init.js';
import {
  deriveConversationTopicTitle,
  escapeHtml,
  formatFileSizeLabel,
  renderSafeMarkdown,
  sanitizeConversationTitle,
  shouldShowStarterSuggestions,
  validateUploadFile,
} from '../../shared/js/utils/pure-logic.js';
import {
  autoGenerateConversationTitle,
  deleteConversation,
  fetchConversationMessages,
  fetchUserConversations,
  renameConversation,
  uploadAiAttachment,
} from '../../shared/js/services/ai-chat-service.js';
import { identifyBirdImage, streamGeminiChat } from '../../shared/js/services/gemini-stream-service.js';
import { clearActiveFollowUps, renderBirdieMessageExtras } from '../../shared/js/components/birdie-message-ui.js';
import { showToast } from '../../shared/js/components/toast.js';

const SUGGESTED_PROMPTS = [
  'Which Philippine birds are endangered?',
  'What makes the Philippine Eagle unique?',
  'How can I identify a bird I spotted?',
];

const ACTIVE_CONV_KEY = 'bantay_ibon_active_conv';

let currentUser = null;
let conversations = [];
let activeConvId = null;
let guestHistory = [];
let pendingAttachment = null;
let pendingPreviewUrl = null;
let activeController = null;
let isStreaming = false;
let searchFilter = '';
let hasFocusedOrClickedInput = false;
let hasPlacedQuestion = false;

async function initAiChatPage() {
  const { authContext } = await initPublicPage({ pageKey: 'ai-chat', enableWidget: false });
  currentUser = authContext?.user || null;

  const params = new URLSearchParams(window.location.search);
  const urlConvId = params.get('conversation');
  if (currentUser && urlConvId) {
    activeConvId = urlConvId;
    window.sessionStorage.setItem(ACTIVE_CONV_KEY, activeConvId);
  } else if (currentUser) {
    activeConvId = window.sessionStorage.getItem(ACTIVE_CONV_KEY) || null;
  }

  bindControls();
  updateAuthStatusUi();

  if (currentUser) {
    await refreshConversations();
    if (activeConvId) {
      await loadConversationThread(activeConvId);
    } else {
      renderEmptyThread();
    }
  } else {
    renderConversationSidebar();
    renderEmptyThread();
  }
}

function bindControls() {
  const workspace = document.getElementById('ai-workspace');
  const sidebar = document.getElementById('ai-history-sidebar');
  const toggleBtn = document.getElementById('toggle-sidebar-btn');
  const closeMobileBtn = document.getElementById('close-sidebar-mobile');
  const newChatBtn = document.getElementById('new-chat-btn');
  const convSearch = document.getElementById('conv-search');
  const form = document.getElementById('ai-page-form');
  const input = document.getElementById('ai-page-input');
  const stopBtn = document.getElementById('ai-page-stop');
  const uploadBtn = document.getElementById('ai-page-upload-btn');
  const fileInput = document.getElementById('ai-page-file');

  toggleBtn.addEventListener('click', () => {
    if (window.innerWidth <= 900) {
      sidebar.classList.toggle('is-mobile-open');
    } else {
      workspace.classList.toggle('is-sidebar-collapsed');
    }
  });

  closeMobileBtn.addEventListener('click', () => {
    sidebar.classList.remove('is-mobile-open');
  });

  newChatBtn.addEventListener('click', () => {
    if (isStreaming) return;
    activeConvId = null;
    guestHistory = [];
    hasFocusedOrClickedInput = false;
    hasPlacedQuestion = false;
    window.sessionStorage.removeItem(ACTIVE_CONV_KEY);
    document.getElementById('active-conv-title').textContent = 'New Bird Conversation';
    document.getElementById('active-conv-actions').innerHTML = '';
    renderConversationSidebar();
    renderEmptyThread();
    syncPageSuggestionsVisibility();
    sidebar.classList.remove('is-mobile-open');
  });

  convSearch.addEventListener('input', (e) => {
    searchFilter = e.target.value.trim().toLowerCase();
    renderConversationSidebar();
  });

  stopBtn.addEventListener('click', () => activeController?.abort());

  renderStarterSuggestionButtons();
  const activateSuggestions = () => {
    hasFocusedOrClickedInput = true;
    syncPageSuggestionsVisibility();
  };
  input.addEventListener('focus', activateSuggestions);
  input.addEventListener('click', activateSuggestions);
  input.addEventListener('input', () => {
    hasFocusedOrClickedInput = true;
    syncPageSuggestionsVisibility();
  });

  const handleSelectedUpload = async (file) => {
    if (!file || !currentUser) return;
    const check = validateUploadFile(file, { allowDocuments: true });
    if (!check.valid) {
      showToast(check.error, 'error');
      return;
    }
    try {
      if (uploadBtn) uploadBtn.disabled = true;
      const uploaded = await uploadAiAttachment(currentUser.id, file);
      setPendingAttachmentPreview(uploaded, file);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (uploadBtn) uploadBtn.disabled = false;
    }
  };

  uploadBtn.addEventListener('click', () => {
    if (!currentUser) {
      showToast('Please sign in to upload bird photographs or documents.', 'info');
      return;
    }
    if (isStreaming) return;
    fileInput.click();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    await handleSelectedUpload(file);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitMessage(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage(input.value);
    }
  });
}

function renderStarterSuggestionButtons() {
  const sugBox = document.getElementById('ai-page-suggestions');
  if (!sugBox) return;
  sugBox.innerHTML = SUGGESTED_PROMPTS.slice(0, 3)
    .map((p) => `<button type="button" class="ai-suggestion-btn" data-starter-prompt="${escapeHtml(p)}">${escapeHtml(p)}</button>`)
    .join('');
  sugBox.querySelectorAll('[data-starter-prompt]').forEach((btn) => {
    btn.addEventListener('click', () => submitMessage(btn.getAttribute('data-starter-prompt')));
  });
}

function syncPageSuggestionsVisibility() {
  const sugBox = document.getElementById('ai-page-suggestions');
  const input = document.getElementById('ai-page-input');
  if (!sugBox || !input) return;
  sugBox.hidden = !shouldShowStarterSuggestions({
    isConversationOpen: true,
    hasFocusedInput: hasFocusedOrClickedInput,
    hasPlacedQuestion,
    inputValue: input.value,
  });
}

function updateAuthStatusUi() {
  const hint = document.getElementById('ai-auth-status-hint');
  if (currentUser) {
    hint.textContent = '';
  } else {
    hint.innerHTML = 'Guest session · <a href="/src/pages/login/login.html?next=/src/pages/ai-chat/ai-chat.html" style="text-decoration:underline;">Sign in</a> for persistent history &amp; photo identification';
  }
}

async function refreshConversations() {
  if (!currentUser) return;
  const { data, error } = await fetchUserConversations(currentUser.id);
  if (error) {
    showToast(error, 'error');
    return;
  }
  conversations = data || [];
  renderConversationSidebar();
}

function renderConversationSidebar() {
  const listEl = document.getElementById('conv-list');
  if (!currentUser) {
    listEl.innerHTML = `
      <div style="padding:16px 8px; text-align:center;">
        <p class="form-hint">Sign in to view and manage your saved AI conversation history.</p>
        <a href="/src/pages/login/login.html?next=/src/pages/ai-chat/ai-chat.html" class="btn btn-sm btn-primary" style="margin-top:10px;">Sign In</a>
      </div>
    `;
    return;
  }

  const filtered = conversations.filter((c) => {
    if (!searchFilter) return true;
    const clean = sanitizeConversationTitle(c.title, 'Bird Conversation');
    return clean.toLowerCase().includes(searchFilter);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<p class="form-hint" style="padding:12px;">${conversations.length === 0 ? 'No saved conversations yet.' : 'No matching conversations.'}</p>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((conv) => {
      const displayTitle = sanitizeConversationTitle(conv.title, 'Bird Conversation');
      return `
      <div class="ai-conv-item ${conv.id === activeConvId ? 'is-active' : ''}">
        <button type="button" class="ai-conv-item__btn" data-select-conv="${escapeHtml(conv.id)}" title="${escapeHtml(displayTitle)}">
          <span class="ai-conv-item__title">${escapeHtml(displayTitle)}</span>
          <span class="ai-conv-item__date">${escapeHtml(new Date(conv.updated_at || conv.created_at).toLocaleDateString())}</span>
        </button>
        <button type="button" class="btn btn-sm btn-ghost" data-delete-conv="${escapeHtml(conv.id)}" aria-label="Delete conversation ${escapeHtml(displayTitle)}" style="min-height:28px; padding:2px 8px;">&times;</button>
      </div>
    `;
    })
    .join('');

  listEl.querySelectorAll('[data-select-conv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isStreaming) return;
      const id = btn.getAttribute('data-select-conv');
      loadConversationThread(id);
      document.getElementById('ai-history-sidebar').classList.remove('is-mobile-open');
    });
  });

  listEl.querySelectorAll('[data-delete-conv]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-delete-conv');
      try {
        await deleteConversation(currentUser.id, id);
        if (activeConvId === id) {
          activeConvId = null;
          window.sessionStorage.removeItem(ACTIVE_CONV_KEY);
          renderEmptyThread();
        }
        await refreshConversations();
        showToast('Conversation deleted.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

async function loadConversationThread(convId) {
  if (!currentUser) return;
  const conv = conversations.find((c) => c.id === convId);
  if (!conv) {
    activeConvId = null;
    renderEmptyThread();
    return;
  }

  activeConvId = convId;
  window.sessionStorage.setItem(ACTIVE_CONV_KEY, activeConvId);
  const displayTitle = sanitizeConversationTitle(conv.title, 'Bird Conversation');
  document.getElementById('active-conv-title').textContent = displayTitle;
  const host = document.getElementById('active-conv-actions');
  if (host) host.innerHTML = '';
  renderConversationSidebar();
  autoUpgradeConversationTitle(convId, conv.title || '');

  const thread = document.getElementById('ai-thread');
  thread.innerHTML = '<p class="form-hint">Loading messages...</p>';

  const { data, error } = await fetchConversationMessages(convId, currentUser.id);
  if (error) {
    thread.innerHTML = `<p class="form-error">${escapeHtml(error)}</p>`;
    return;
  }
  if (!data || data.length === 0) {
    renderEmptyThread();
    return;
  }

  hasPlacedQuestion = true;
  syncPageSuggestionsVisibility();
  thread.innerHTML = '';
  for (const m of data) {
    appendThreadBubble(
      m.role === 'user' ? 'user' : 'assistant',
      m.role === 'user' ? `<p>${escapeHtml(m.content)}</p>` : renderSafeMarkdown(m.content),
      m.attachment_name ? `Attachment: ${m.attachment_name}` : new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    );
  }
}

async function autoUpgradeConversationTitle(convId, currentTitle) {
  if (!currentUser || !convId) return;
  const rawTrimmed = String(currentTitle || '').trim();
  const sanitized = sanitizeConversationTitle(rawTrimmed, '');
  const isGeneric =
    !sanitized ||
    sanitized === 'New Bird Conversation' ||
    sanitized === 'Bird Conversation';
  const looksLikeRawQuestion =
    (sanitized.length > 38 && /\?$/.test(sanitized)) ||
    /^(can you|what is|tell me|how do|please|where can|which bird|could you|i want to)/i.test(sanitized);

  if (!isGeneric && !looksLikeRawQuestion) {
    if (sanitized !== rawTrimmed) {
      renameConversation(currentUser.id, convId, sanitized)
        .then(() => {
          const item = conversations.find((c) => c.id === convId);
          if (item) item.title = sanitized;
          renderConversationSidebar();
        })
        .catch(() => {});
    }
    return;
  }

  try {
    const rawNewTitle = await autoGenerateConversationTitle(convId);
    const cleanNewTitle = sanitizeConversationTitle(rawNewTitle, '');
    if (cleanNewTitle && cleanNewTitle !== rawTrimmed) {
      if (activeConvId === convId) {
        const titleEl = document.getElementById('active-conv-title');
        if (titleEl) titleEl.textContent = cleanNewTitle;
      }
      await refreshConversations();
    }
  } catch {
    // Non-blocking background enhancement
  }
}

function renderEmptyThread() {
  hasPlacedQuestion = false;
  syncPageSuggestionsVisibility();
  const thread = document.getElementById('ai-thread');
  thread.innerHTML = `
    <div class="ai-msg ai-msg--assistant">
      <div class="ai-msg__content">${renderSafeMarkdown(
        "Hi there! I'm **Birdie**, your Philippine bird & conservation companion. Ask about a species, habitat, or sighting — or tap the message box below for ideas."
      )}</div>
      <div class="ai-msg__meta">Birdie Companion</div>
    </div>
    <div class="ai-empty-hero">
      <h2>Explore the world of Philippine birds</h2>
      <p style="color:var(--muted);">
        Click the message box below to see helpful starter questions, or upload a bird photo when signed in.
      </p>
    </div>
  `;
}

function appendThreadBubble(role, htmlContent, metaText = '') {
  const thread = document.getElementById('ai-thread');
  const emptyHero = thread.querySelector('.ai-empty-hero');
  if (emptyHero) emptyHero.remove();

  const el = document.createElement('div');
  el.className = `ai-msg ai-msg--${role}`;
  el.innerHTML = `
    <div class="ai-msg__content">${htmlContent}</div>
    ${metaText ? `<div class="ai-msg__meta">${escapeHtml(metaText)}</div>` : ''}
  `;
  thread.appendChild(el);
  thread.scrollTop = thread.scrollHeight;
  return el;
}

function clearPendingAttachmentPreview() {
  if (pendingPreviewUrl) {
    URL.revokeObjectURL(pendingPreviewUrl);
    pendingPreviewUrl = null;
  }
  pendingAttachment = null;
  const attachBox = document.getElementById('ai-page-attachment');
  if (attachBox) {
    attachBox.style.display = 'none';
    attachBox.innerHTML = '';
  }
}

function setPendingAttachmentPreview(uploaded, originalFile) {
  clearPendingAttachmentPreview();
  pendingAttachment = uploaded;
  const preview = document.getElementById('ai-page-attachment');
  if (!preview) return;
  const isImg = uploaded?.kind === 'image';
  if (isImg && originalFile) {
    pendingPreviewUrl = URL.createObjectURL(originalFile);
  }
  const sizeLabel = formatFileSizeLabel(originalFile?.size || 0);
  const thumbHtml = isImg && pendingPreviewUrl
    ? `<img src="${pendingPreviewUrl}" alt="Uploaded bird preview" class="ai-attachment-preview__thumb" />`
    : `<span class="ai-attachment-preview__doc">${escapeHtml(uploaded.kind === 'image' ? 'IMG' : 'DOC')}</span>`;
  preview.style.display = 'flex';
  preview.innerHTML = `
    <div class="ai-attachment-preview__info">
      ${thumbHtml}
      <div class="ai-attachment-preview__text">
        <span class="ai-attachment-preview__name">${escapeHtml(uploaded.name)}</span>
        <span class="ai-attachment-preview__meta">${escapeHtml([sizeLabel, isImg ? 'Bird photo ready' : 'Document'].filter(Boolean).join(' · '))}</span>
      </div>
    </div>
    <button type="button" class="btn btn-sm btn-ghost" id="ai-page-remove-attach">Remove</button>
  `;
  preview.querySelector('#ai-page-remove-attach')?.addEventListener('click', clearPendingAttachmentPreview);
}

function setStreamingState(active) {
  isStreaming = active;
  document.getElementById('ai-page-send').style.display = active ? 'none' : 'inline-flex';
  document.getElementById('ai-page-stop').style.display = active ? 'inline-flex' : 'none';
  document.getElementById('ai-page-input').disabled = active;
  const uploadBtn = document.getElementById('ai-page-upload-btn');
  if (uploadBtn) uploadBtn.disabled = active;
}

async function runStreamForBubble({ text, attachmentSnapshot, assistantBubble, retry = false }) {
  const contentDiv = assistantBubble.querySelector('.ai-msg__content');
  const metaDiv = assistantBubble.querySelector('.ai-msg__meta');
  const thread = document.getElementById('ai-thread');
  const isImageId = attachmentSnapshot?.kind === 'image';
  const messageText = text || (isImageId ? 'Identify the bird species shown in this photograph.' : 'Please analyze the attached file.');

  contentDiv.innerHTML = isImageId
    ? '<p><em>Analyzing bird photograph with Gemini Vision…</em></p>'
    : '<p><em>Thinking…</em></p>';
  metaDiv.textContent = isImageId ? 'Gemini Vision · Bird ID' : 'Birdie AI';

  let accumulated = '';
  let errorHandled = false;
  activeController = new AbortController();
  setStreamingState(true);

  const renderErrorWithRetry = (rawErrMsg) => {
    errorHandled = true;
    const errMsg = rawErrMsg || 'Unable to generate an AI response right now. Please try again.';
    metaDiv.textContent = 'Request failed';
    contentDiv.innerHTML = `
      <div class="ai-msg__error-wrap">
        <p class="ai-msg__error-text">${escapeHtml(errMsg)}</p>
        <button type="button" class="ai-retry-btn">Retry</button>
      </div>
    `;
    contentDiv.querySelector('.ai-retry-btn')?.addEventListener('click', () => {
      if (isStreaming) return;
      runStreamForBubble({ text, attachmentSnapshot, assistantBubble, retry: true });
    });
    thread.scrollTop = thread.scrollHeight;
  };

  try {
    if (isImageId) {
      const idRes = await identifyBirdImage({
        attachment: attachmentSnapshot,
        question: text,
        conversationId: currentUser ? activeConvId : null,
        contextType: 'bird_identification',
        retry,
        signal: activeController.signal,
      });

      if (idRes?.aborted) {
        metaDiv.textContent = 'Identification stopped';
        contentDiv.innerHTML = '<p><em>Photo analysis cancelled.</em></p>';
        return;
      }

      if (idRes?.conversationId && currentUser) {
        activeConvId = idRes.conversationId;
        window.sessionStorage.setItem(ACTIVE_CONV_KEY, activeConvId);
        if (idRes.conversationTitle) {
          const activeTitleEl = document.getElementById('active-conv-title');
          if (activeTitleEl) {
            activeTitleEl.textContent = sanitizeConversationTitle(
              idRes.conversationTitle,
              'Bird Photo Identification'
            );
          }
        }
        await refreshConversations();
      } else if (!currentUser && idRes?.identification?.commonName) {
        const activeTitleEl = document.getElementById('active-conv-title');
        if (activeTitleEl) activeTitleEl.textContent = `${idRes.identification.commonName} Identification`;
      }

      contentDiv.innerHTML = renderSafeMarkdown(idRes?.assistantMarkdown || '');
      metaDiv.textContent = idRes?.groundedCount
        ? 'Verified against Bantay Ibon species database · Gemini Vision'
        : 'AI ornithological analysis · Gemini Vision';
      renderBirdieMessageExtras(
        assistantBubble,
        {
          identification: idRes?.identification,
          speciesCards: idRes?.speciesCards,
          followUps: idRes?.followUps,
          actions: idRes?.actions,
        },
        (followUpPrompt) => {
          submitMessage(followUpPrompt);
        }
      );
      thread.scrollTop = thread.scrollHeight;
      return;
    }

    const result = await streamGeminiChat({
      message: messageText,
      conversationId: currentUser ? activeConvId : null,
      contextType: 'general',
      attachment: attachmentSnapshot,
      guestHistory,
      retry,
      signal: activeController.signal,
      onMeta: (meta) => {
        if (meta?.conversationId && currentUser && !activeConvId) {
          activeConvId = meta.conversationId;
          window.sessionStorage.setItem(ACTIVE_CONV_KEY, activeConvId);
        }
      },
      onToken: (chunk) => {
        accumulated += chunk;
        contentDiv.innerHTML = renderSafeMarkdown(accumulated);
        thread.scrollTop = thread.scrollHeight;
      },
      onDone: async (doneMeta) => {
        if (doneMeta?.conversationId && currentUser) {
          activeConvId = doneMeta.conversationId;
          window.sessionStorage.setItem(ACTIVE_CONV_KEY, activeConvId);
          if (doneMeta.conversationTitle) {
            const activeTitleEl = document.getElementById('active-conv-title');
            if (activeTitleEl) {
              activeTitleEl.textContent = sanitizeConversationTitle(
                doneMeta.conversationTitle,
                'Bird Conversation'
              );
            }
          }
          await refreshConversations();
        } else if (!currentUser && accumulated) {
          guestHistory.push({ role: 'user', content: messageText });
          guestHistory.push({ role: 'assistant', content: accumulated });
          const guestTitle = sanitizeConversationTitle(
            deriveConversationTopicTitle(guestHistory, 'Bird Conversation'),
            'Bird Conversation'
          );
          const activeTitleEl = document.getElementById('active-conv-title');
          if (activeTitleEl) activeTitleEl.textContent = guestTitle;
        }
        metaDiv.textContent = doneMeta?.groundedCount
          ? `Grounded with ${doneMeta.groundedCount} Bantay Ibon record(s) · Birdie AI`
          : 'Birdie AI';
        renderBirdieMessageExtras(assistantBubble, doneMeta, (followUpPrompt) => {
          submitMessage(followUpPrompt);
        });
        thread.scrollTop = thread.scrollHeight;
      },
      onError: (err) => {
        renderErrorWithRetry(err?.message);
      },
    });

    if (result?.aborted) {
      metaDiv.textContent = 'Generation stopped (incomplete response)';
      if (!accumulated) contentDiv.innerHTML = '<p><em>Generation cancelled.</em></p>';
    }
  } catch (err) {
    if (!errorHandled && err?.name !== 'AbortError') {
      renderErrorWithRetry(err?.message);
    }
  } finally {
    activeController = null;
    setStreamingState(false);
  }
}

async function submitMessage(rawText) {
  const text = String(rawText || '').trim();
  if ((!text && !pendingAttachment) || isStreaming) return;

  const thread = document.getElementById('ai-thread');
  hasPlacedQuestion = true;
  syncPageSuggestionsVisibility();
  clearActiveFollowUps(thread);

  const attachmentSnapshot = pendingAttachment;
  appendThreadBubble(
    'user',
    `<p>${escapeHtml(text || `Analyze ${attachmentSnapshot.name}`)}</p>`,
    attachmentSnapshot ? `Attached: ${attachmentSnapshot.name}` : 'Just now'
  );

  document.getElementById('ai-page-input').value = '';
  clearPendingAttachmentPreview();

  const assistantBubble = appendThreadBubble(
    'assistant',
    '<p><em>Thinking…</em></p>',
    attachmentSnapshot?.kind === 'image' ? 'Gemini Vision · Bird ID' : 'Birdie AI'
  );
  await runStreamForBubble({ text, attachmentSnapshot, assistantBubble, retry: false });
}

initAiChatPage();
