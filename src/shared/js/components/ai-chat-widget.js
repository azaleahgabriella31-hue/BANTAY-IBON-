import {
  escapeHtml,
  formatFileSizeLabel,
  renderSafeMarkdown,
  shouldShowStarterSuggestions,
  validateUploadFile,
} from '../utils/pure-logic.js';
import { getCurrentUserContext } from '../auth/auth-service.js';
import { fetchConversationMessages, uploadAiAttachment } from '../services/ai-chat-service.js';
import { identifyBirdImage, streamGeminiChat } from '../services/gemini-stream-service.js';
import { clearActiveFollowUps, renderBirdieMessageExtras } from './birdie-message-ui.js';
import { showToast } from './toast.js';

const SUGGESTIONS_BY_PAGE = {
  home: [
    'What endangered birds can I discover?',
    'How can I help Philippine bird conservation?',
    'Which bird should I learn about first?',
  ],
  explore: [
    'How do I identify a bird from its features?',
    'What is the difference between Endangered and Vulnerable?',
    'Which Philippine birds are critically endangered?',
  ],
  'species-detail': [
    'What makes this bird unique?',
    'What threats does this species face?',
    'What is known about its habitat?',
    'How can this species be protected?',
  ],
  conservation: [
    'How can individuals support bird conservation?',
    'What are common threats to Philippine birds?',
    'How can habitats be protected?',
  ],
  quizzes: [
    'Can you explain this bird-related topic?',
    'Help me understand Philippine bird conservation.',
    'What should I learn before taking the quiz?',
  ],
  'emergency-contacts': [
    'What should I do if I find an injured wild bird?',
    'Why should I contact wildlife authorities?',
    'What should I avoid doing when I find wildlife?',
  ],
  laws: [
    'What is the purpose of Philippine wildlife protection laws?',
    'Explain this wildlife protection topic in simpler terms.',
    'Why is wildlife trafficking harmful?',
  ],
  'help-center': [
    'How do I use Bantay Ibon?',
    'How can I save a bird to my favorites?',
    'How do I access my AI conversation history?',
  ],
  'bird-journal': [
    'Help me understand this bird observation.',
    'What features should I record?',
    'Could this observation match a Philippine bird species?',
  ],
};

const ACTIVE_CONV_KEY = 'bantay_ibon_active_conv';

export async function initFloatingAiWidget({ pageKey = 'home', speciesContext = null } = {}) {
  if (document.getElementById('ai-floating-root')) return null;

  const root = document.createElement('div');
  root.id = 'ai-floating-root';
  document.body.appendChild(root);

  const suggestions = (SUGGESTIONS_BY_PAGE[pageKey] || SUGGESTIONS_BY_PAGE.home).slice(0, 3);
  let userContext = await getCurrentUserContext().catch(() => ({ user: null }));
  let activeConversationId = userContext.user
    ? window.sessionStorage.getItem(ACTIVE_CONV_KEY) || null
    : null;
  let guestHistory = [];
  let pendingAttachment = null;
  let activeController = null;
  let isStreaming = false;
  let isConversationOpen = false;
  let hasPlacedQuestion = false;
  let hasFocusedOrClickedInput = false;

  const expandHref = () =>
    activeConversationId
      ? `/src/pages/ai-chat/ai-chat.html?conversation=${encodeURIComponent(activeConversationId)}`
      : '/src/pages/ai-chat/ai-chat.html';

  root.innerHTML = `
    <button type="button" class="ai-fab" id="ai-fab-toggle" aria-expanded="false" aria-controls="ai-widget-panel" aria-label="Open Birdie assistant">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <path d="M12 3c4.5 0 8 3.2 8 7.4 0 2.1-.9 4-2.4 5.3L19 20l-4.2-1.4c-.9.3-1.8.4-2.8.4-4.5 0-8-3.2-8-7.4S7.5 3 12 3Z"/>
      </svg>
      <span>Ask AI</span>
    </button>

    <section class="ai-widget-panel" id="ai-widget-panel" aria-label="Birdie Assistant" aria-hidden="true">
      <header class="ai-widget__header">
        <div class="ai-widget__title-wrap">
          <h2 class="ai-widget__title">Birdie</h2>
          <p class="ai-widget__subtitle" id="ai-widget-subtitle">
            ${speciesContext ? `Context: ${escapeHtml(speciesContext.common_name)}` : 'Philippine Bird & Conservation Guide'}
          </p>
        </div>
        <div class="ai-widget__header-actions">
          <button type="button" id="ai-widget-new-chat" class="ai-icon-btn" title="Start new conversation" aria-label="Start new conversation">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          </button>
          <a href="${expandHref()}" id="ai-widget-expand" class="ai-icon-btn" title="Open full AI Chat page" aria-label="Expand to full AI Chat page">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
          </a>
          <button type="button" id="ai-widget-close" class="ai-icon-btn" aria-label="Close AI chatbox">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
      </header>

      <div class="ai-widget__notice" id="ai-widget-notice"></div>

      <div class="ai-widget__messages" id="ai-widget-messages" aria-live="polite"></div>

      <div class="ai-suggestions" id="ai-widget-suggestions" hidden>
        ${suggestions
          .map(
            (q) =>
              `<button type="button" class="ai-suggestion-btn" data-ai-suggestion="${escapeHtml(q)}">${escapeHtml(q)}</button>`
          )
          .join('')}
      </div>

      <form class="ai-composer" id="ai-widget-form">
        <div class="ai-attachment-preview" id="ai-widget-attachment" style="display:none;"></div>
        <div class="ai-composer__row">
          <input type="file" id="ai-widget-file" accept=".jpg,.jpeg,.png,.webp,.pdf,.txt" class="sr-only" />
          <button type="button" id="ai-widget-upload-btn" class="ai-icon-btn" title="Attach image or PDF/TXT" aria-label="Attach image or document">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
          </button>
          <textarea
            id="ai-widget-input"
            class="ai-composer__input"
            rows="1"
            placeholder="Ask about Philippine birds..."
            aria-label="Message Birdie"
          ></textarea>
          <button type="submit" id="ai-widget-send" class="btn btn-sm btn-primary">Send</button>
          <button type="button" id="ai-widget-stop" class="btn btn-sm btn-danger" style="display:none;">Stop</button>
        </div>
      </form>
    </section>
  `;

  const fab = root.querySelector('#ai-fab-toggle');
  const panel = root.querySelector('#ai-widget-panel');
  const closeBtn = root.querySelector('#ai-widget-close');
  const newChatBtn = root.querySelector('#ai-widget-new-chat');
  const expandLink = root.querySelector('#ai-widget-expand');
  const noticeEl = root.querySelector('#ai-widget-notice');
  const messagesEl = root.querySelector('#ai-widget-messages');
  const suggestionsEl = root.querySelector('#ai-widget-suggestions');
  const form = root.querySelector('#ai-widget-form');
  const inputEl = root.querySelector('#ai-widget-input');
  const sendBtn = root.querySelector('#ai-widget-send');
  const stopBtn = root.querySelector('#ai-widget-stop');
  const uploadBtn = root.querySelector('#ai-widget-upload-btn');
  const fileInput = root.querySelector('#ai-widget-file');
  const attachPreview = root.querySelector('#ai-widget-attachment');

  function updateNoticeAndUploadState() {
    expandLink.href = expandHref();
    if (userContext.user) {
      noticeEl.innerHTML = `<span>Signed in · Conversations saved to your account</span>`;
      uploadBtn.disabled = false;
    } else {
      noticeEl.innerHTML = `
        <span>Guest session (not saved) · <a href="/src/pages/login/login.html" style="text-decoration:underline;font-weight:600;">Sign in</a> for history &amp; image ID</span>
      `;
      uploadBtn.disabled = false; // triggers polite sign-in toast if guest clicks
    }
  }

  function appendMessage(role, contentHtml, metaText = '') {
    const bubble = document.createElement('div');
    bubble.className = `ai-msg ai-msg--${role}`;
    bubble.innerHTML = `
      <div class="ai-msg__content">${contentHtml}</div>
      ${metaText ? `<div class="ai-msg__meta">${escapeHtml(metaText)}</div>` : ''}
    `;
    messagesEl.appendChild(bubble);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return bubble;
  }

  function appendWelcomeGreeting() {
    const intro = speciesContext
      ? `Hi! I'm **Birdie**. Ask me anything about the **${speciesContext.common_name}** (*${speciesContext.scientific_name || ''}*) — its habitat, threats, or field traits.`
      : `Hi there! I'm **Birdie**, your Philippine bird & conservation companion. Ask about a species, habitat, or sighting — or tap the message box for ideas.`;
    appendMessage('assistant', renderSafeMarkdown(intro), 'Birdie Companion');
  }

  function syncSuggestionsVisibility() {
    const shouldShow = shouldShowStarterSuggestions({
      isConversationOpen,
      hasFocusedInput: hasFocusedOrClickedInput,
      hasPlacedQuestion,
      inputValue: inputEl.value,
    });
    panel.classList.toggle('has-asked-question', !shouldShow);
    if (suggestionsEl) suggestionsEl.hidden = !shouldShow;
  }

  function setQuestionPlaced(placed) {
    hasPlacedQuestion = placed;
    syncSuggestionsVisibility();
  }

  function revealConversation({ fromInput = false } = {}) {
    if (fromInput) {
      hasFocusedOrClickedInput = true;
    }
    if (!isConversationOpen) {
      isConversationOpen = true;
      panel.classList.add('is-conversation-open');
    }
    syncSuggestionsVisibility();
    window.requestAnimationFrame(() => {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    });
  }

  function renderWelcome() {
    messagesEl.innerHTML = '';
    appendWelcomeGreeting();
  }

  async function hydrateAuthenticatedHistory() {
    if (!userContext.user || !activeConversationId) {
      setQuestionPlaced(false);
      renderWelcome();
      return;
    }
    const { data, error } = await fetchConversationMessages(activeConversationId, userContext.user.id);
    if (error || !data || data.length === 0) {
      activeConversationId = null;
      window.sessionStorage.removeItem(ACTIVE_CONV_KEY);
      setQuestionPlaced(false);
      renderWelcome();
      return;
    }
    setQuestionPlaced(true);
    messagesEl.innerHTML = '';
    appendWelcomeGreeting();
    for (const m of data) {
      appendMessage(
        m.role === 'user' ? 'user' : 'assistant',
        m.role === 'user' ? `<p>${escapeHtml(m.content)}</p>` : renderSafeMarkdown(m.content),
        m.attachment_name ? `Attachment: ${m.attachment_name}` : ''
      );
    }
  }

  function setStreamingUi(active) {
    isStreaming = active;
    sendBtn.style.display = active ? 'none' : 'inline-flex';
    stopBtn.style.display = active ? 'inline-flex' : 'none';
    inputEl.disabled = active;
  }

  async function runStreamForBubble({ text, attachmentSnapshot, assistantBubble, retry = false }) {
    const contentDiv = assistantBubble.querySelector('.ai-msg__content');
    const metaDiv = assistantBubble.querySelector('.ai-msg__meta');
    const isImageId = attachmentSnapshot?.kind === 'image';
    const messageText = text || (isImageId ? 'Identify the bird species shown in this photograph.' : 'Please analyze this attachment.');

    contentDiv.innerHTML = isImageId
      ? '<p><em>Analyzing bird photograph with Gemini Vision…</em></p>'
      : '<p><em>Thinking…</em></p>';
    metaDiv.textContent = isImageId ? 'Gemini Vision · Bird ID' : 'Birdie AI';

    let accumulated = '';
    let errorHandled = false;
    activeController = new AbortController();
    setStreamingUi(true);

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
      messagesEl.scrollTop = messagesEl.scrollHeight;
    };

    try {
      if (isImageId) {
        const idRes = await identifyBirdImage({
          attachment: attachmentSnapshot,
          question: text,
          conversationId: userContext.user ? activeConversationId : null,
          contextType: pageKey === 'bird-journal' ? 'journal' : 'bird_identification',
          retry,
          signal: activeController.signal,
        });

        if (idRes?.aborted) {
          metaDiv.textContent = 'Identification stopped';
          contentDiv.innerHTML = '<p><em>Photo analysis cancelled.</em></p>';
          return;
        }

        if (idRes?.conversationId && userContext.user) {
          activeConversationId = idRes.conversationId;
          window.sessionStorage.setItem(ACTIVE_CONV_KEY, activeConversationId);
          expandLink.href = expandHref();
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
            submitPrompt(followUpPrompt);
          }
        );
        messagesEl.scrollTop = messagesEl.scrollHeight;
        return;
      }

      const result = await streamGeminiChat({
        message: messageText,
        conversationId: userContext.user ? activeConversationId : null,
        contextType: speciesContext ? 'species' : pageKey === 'bird-journal' ? 'journal' : 'general',
        speciesId: speciesContext?.id || null,
        attachment: attachmentSnapshot,
        guestHistory,
        retry,
        signal: activeController.signal,
        onMeta: (meta) => {
          if (meta?.conversationId && userContext.user) {
            activeConversationId = meta.conversationId;
            window.sessionStorage.setItem(ACTIVE_CONV_KEY, activeConversationId);
            expandLink.href = expandHref();
          }
        },
        onToken: (chunk) => {
          accumulated += chunk;
          contentDiv.innerHTML = renderSafeMarkdown(accumulated);
          messagesEl.scrollTop = messagesEl.scrollHeight;
        },
        onDone: (doneMeta) => {
          if (doneMeta?.conversationId && userContext.user) {
            activeConversationId = doneMeta.conversationId;
            window.sessionStorage.setItem(ACTIVE_CONV_KEY, activeConversationId);
            expandLink.href = expandHref();
          }
          if (!userContext.user && accumulated) {
            guestHistory.push({ role: 'user', content: messageText });
            guestHistory.push({ role: 'assistant', content: accumulated });
          }
          metaDiv.textContent = doneMeta?.groundedCount
            ? `Grounded with ${doneMeta.groundedCount} Bantay Ibon record(s) · Birdie AI`
            : 'Birdie AI';
          renderBirdieMessageExtras(assistantBubble, doneMeta, (followUpPrompt) => {
            submitPrompt(followUpPrompt);
          });
          messagesEl.scrollTop = messagesEl.scrollHeight;
        },
        onError: (err) => {
          renderErrorWithRetry(err?.message);
        },
      });

      if (result?.aborted) {
        metaDiv.textContent = 'Generation stopped (incomplete response)';
        if (!accumulated) {
          contentDiv.innerHTML = '<p><em>Response cancelled.</em></p>';
        }
      }
    } catch (err) {
      if (!errorHandled && err?.name !== 'AbortError') {
        renderErrorWithRetry(err?.message);
      }
    } finally {
      activeController = null;
      setStreamingUi(false);
    }
  }

  async function submitPrompt(promptText) {
    const text = String(promptText || '').trim();
    if (!text && !pendingAttachment) return;
    if (isStreaming) return;

    revealConversation();
    setQuestionPlaced(true);
    clearActiveFollowUps(messagesEl);

    const attachmentSnapshot = pendingAttachment;
    appendMessage(
      'user',
      `<p>${escapeHtml(text || 'Please analyze the attached file.')}</p>`,
      attachmentSnapshot ? `Attached: ${attachmentSnapshot.name}` : ''
    );

    inputEl.value = '';
    pendingAttachment = null;
    attachPreview.style.display = 'none';
    attachPreview.innerHTML = '';

    const assistantBubble = appendMessage(
      'assistant',
      '<p><em>Thinking…</em></p>',
      attachmentSnapshot?.kind === 'image' ? 'Gemini Vision · Bird ID' : 'Birdie AI'
    );
    await runStreamForBubble({ text, attachmentSnapshot, assistantBubble, retry: false });
  }

  function setPanelOpen(open) {
    panel.classList.toggle('is-open', open);
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    fab.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && isConversationOpen) {
      window.requestAnimationFrame(() => {
        messagesEl.scrollTop = messagesEl.scrollHeight;
      });
    }
  }

  fab.addEventListener('click', () => setPanelOpen(!panel.classList.contains('is-open')));
  closeBtn.addEventListener('click', () => setPanelOpen(false));
  newChatBtn?.addEventListener('click', () => {
    if (isStreaming) return;
    activeConversationId = null;
    guestHistory = [];
    pendingAttachment = null;
    attachPreview.style.display = 'none';
    attachPreview.innerHTML = '';
    inputEl.value = '';
    hasFocusedOrClickedInput = false;
    window.sessionStorage.removeItem(ACTIVE_CONV_KEY);
    expandLink.href = expandHref();
    setQuestionPlaced(false);
    renderWelcome();
  });
  stopBtn.addEventListener('click', () => activeController?.abort());
  inputEl.addEventListener('focus', () => revealConversation({ fromInput: true }));
  inputEl.addEventListener('click', () => revealConversation({ fromInput: true }));
  inputEl.addEventListener('input', () => {
    revealConversation({ fromInput: true });
    syncSuggestionsVisibility();
  });

  root.querySelectorAll('[data-ai-suggestion]').forEach((btn) => {
    btn.addEventListener('click', () => {
      submitPrompt(btn.getAttribute('data-ai-suggestion'));
    });
  });

  uploadBtn.addEventListener('click', () => {
    if (!userContext.user) {
      showToast('Please sign in to upload bird photographs or documents for AI analysis.', 'info');
      return;
    }
    fileInput.click();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file || !userContext.user) return;
    const check = validateUploadFile(file, { allowDocuments: true });
    if (!check.valid) {
      showToast(check.error, 'error');
      return;
    }
    try {
      uploadBtn.disabled = true;
      const uploaded = await uploadAiAttachment(userContext.user.id, file);
      pendingAttachment = uploaded;
      const sizeLabel = formatFileSizeLabel(file.size);
      attachPreview.style.display = 'flex';
      attachPreview.innerHTML = `
        <span>${escapeHtml(uploaded.name)}${sizeLabel ? ` (${escapeHtml(sizeLabel)})` : ''}</span>
        <button type="button" class="btn btn-sm btn-ghost" id="ai-widget-remove-attach">Remove</button>
      `;
      attachPreview.querySelector('#ai-widget-remove-attach')?.addEventListener('click', () => {
        pendingAttachment = null;
        attachPreview.style.display = 'none';
        attachPreview.innerHTML = '';
      });
    } catch (err) {
      showToast(err.message || 'File upload failed.', 'error');
    } finally {
      uploadBtn.disabled = false;
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitPrompt(inputEl.value);
  });

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitPrompt(inputEl.value);
    }
  });

  updateNoticeAndUploadState();
  await hydrateAuthenticatedHistory();

  return {
    openWithPrompt(prompt) {
      setPanelOpen(true);
      revealConversation({ fromInput: true });
      if (prompt) submitPrompt(prompt);
    },
    openPanel() {
      setPanelOpen(true);
    },
    clearSessionOnSignOut() {
      activeController?.abort();
      userContext = { user: null };
      activeConversationId = null;
      guestHistory = [];
      pendingAttachment = null;
      isConversationOpen = false;
      hasFocusedOrClickedInput = false;
      panel.classList.remove('is-conversation-open');
      setQuestionPlaced(false);
      window.sessionStorage.removeItem(ACTIVE_CONV_KEY);
      updateNoticeAndUploadState();
      renderWelcome();
    },
  };
}
