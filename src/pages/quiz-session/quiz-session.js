import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml, shuffleQuizQuestions } from '../../shared/js/utils/pure-logic.js';
import { fetchActiveQuizQuestions, submitQuizAttempt } from '../../shared/js/services/quiz-service.js';
import { showToast } from '../../shared/js/components/toast.js';
import { openModal, closeModal } from '../../shared/js/components/modal.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

const QUIZ_ORDER_STORAGE_PREFIX = 'bantay_ibon_last_quiz_order_';

let questions = [];
let currentIndex = 0;
const selectedAnswers = new Map();
let isSubmitting = false;
let quizSubmitted = false;
let difficulty = 'easy';
let isAuthenticated = false;

function getPreviousQuizOrder(diff) {
  const key = `${QUIZ_ORDER_STORAGE_PREFIX}${diff}`;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCurrentQuizOrder(diff, orderedQuestions) {
  const key = `${QUIZ_ORDER_STORAGE_PREFIX}${diff}`;
  try {
    const ids = (orderedQuestions || []).map((q) => q.id);
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

function bindQuizExitConfirmation() {
  if (window.__quizExitBound) return;
  window.__quizExitBound = true;

  document.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (!link) return;
    const isActiveSession = isAuthenticated && questions.length > 0 && !quizSubmitted;
    if (!isActiveSession) return;

    const href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

    e.preventDefault();
    e.stopPropagation();

    openModal({
      title: 'Exit Quiz Session?',
      bodyHtml: `
        <p style="color:var(--text-body); line-height:1.6; text-align:center;">
          Are you sure you want to leave this quiz? Your current progress and selected answers will not be saved.
        </p>
        <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:10px; margin-top:20px;">
          <button type="button" class="btn btn-secondary" id="quiz-exit-stay-btn">Stay in Quiz</button>
          <button type="button" class="btn btn-danger" id="quiz-exit-confirm-btn">Exit Quiz</button>
        </div>
      `,
    });

    document.getElementById('quiz-exit-stay-btn')?.addEventListener('click', () => {
      closeModal();
    });

    document.getElementById('quiz-exit-confirm-btn')?.addEventListener('click', () => {
      closeModal();
      window.location.href = href;
    });
  }, true);

  window.addEventListener('beforeunload', (e) => {
    const isActiveSession = isAuthenticated && questions.length > 0 && !quizSubmitted;
    if (isActiveSession) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

async function initQuizSession() {
  const params = new URLSearchParams(window.location.search);
  difficulty = String(params.get('difficulty') || 'easy').toLowerCase();
  if (!['easy', 'medium', 'hard'].includes(difficulty)) difficulty = 'easy';

  const { authContext } = await initPublicPage({ pageKey: 'quizzes' });
  isAuthenticated = Boolean(authContext?.user);
  bindQuizExitConfirmation();

  const root = document.getElementById('quiz-session-root');
  if (!isAuthenticated) {
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h1 class="empty-state__title">Sign In Required for Graded Quizzes</h1>
        <p class="empty-state__desc">
          Quiz scoring and progress tracking are securely saved to your Bantay Ibon account. Please sign in to begin your ${escapeHtml(difficulty)} quiz.
        </p>
        <a href="/src/pages/login/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}" class="btn btn-primary" style="margin-top:8px;">Sign In to Start</a>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  const { data, error } = await fetchActiveQuizQuestions(difficulty);
  if (error) {
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h1 class="empty-state__title">Unable to Load Quiz</h1>
        <p class="empty-state__desc">${escapeHtml(error)}</p>
        <a href="/src/pages/quizzes/quizzes.html" class="btn btn-secondary" style="margin-top:8px;">Back to Difficulty Selection</a>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  const rawQuestions = data || [];
  if (rawQuestions.length === 0) {
    questions = [];
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h1 class="empty-state__title">No Active ${escapeHtml(difficulty.toUpperCase())} Questions</h1>
        <p class="empty-state__desc">There are currently no active questions published for this difficulty level in Supabase.</p>
        <a href="/src/pages/quizzes/quizzes.html" class="btn btn-secondary" style="margin-top:8px;">Choose Another Level</a>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  const previousOrderIds = getPreviousQuizOrder(difficulty);
  questions = shuffleQuizQuestions(rawQuestions, { previousOrderIds });
  saveCurrentQuizOrder(difficulty, questions);

  renderQuestion();
}

function renderQuestion() {
  const root = document.getElementById('quiz-session-root');
  const q = questions[currentIndex];
  const total = questions.length;
  const pct = Math.round(((currentIndex + 1) / total) * 100);
  const selectedId = selectedAnswers.get(q.id);
  const answeredCount = selectedAnswers.size;

  root.innerHTML = `
    <article class="atlas-panel" style="max-width:760px; margin:0 auto;">
      <div class="meta-line" style="justify-content:center; margin-bottom:12px;">
        <span style="text-transform:capitalize; font-weight:600;">${escapeHtml(difficulty)} Quiz</span>
        <span class="meta-sep">&middot;</span>
        <span class="tabular-nums">${answeredCount} of ${total} answered</span>
      </div>

      <div class="quiz-progress-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
        <div class="quiz-progress-bar__fill" style="width:${pct}%"></div>
      </div>

      <h1 style="text-align:center; font-size:clamp(1.4rem, 2.4vw, 1.85rem); font-family:var(--font-display); line-height:1.4; margin:24px 0 28px; color:var(--text-primary);">${escapeHtml(q.question_text)}</h1>

      <div class="quiz-options-list" role="radiogroup" aria-label="Answer choices">
        ${(q.options || [])
          .map(
            (opt, idx) => `
            <button
              type="button"
              class="quiz-option-btn ${selectedId === opt.id ? 'is-selected' : ''}"
              data-option-id="${escapeHtml(opt.id)}"
              role="radio"
              aria-checked="${selectedId === opt.id ? 'true' : 'false'}"
            >
              <span class="tabular-nums" style="font-weight:600; color:var(--muted);">${String.fromCharCode(65 + idx)}.</span>
              <span>${escapeHtml(opt.option_text)}</span>
            </button>
          `
          )
          .join('')}
      </div>

      <div id="quiz-validation-msg" style="margin-top:14px;"></div>

      <div class="quiz-nav-row">
        <button type="button" id="quiz-prev-btn" class="btn btn-secondary" ${currentIndex === 0 ? 'disabled' : ''}>
          Previous
        </button>

        <div style="display:flex; gap:10px;">
          ${
            currentIndex < total - 1
              ? `<button type="button" id="quiz-next-btn" class="btn btn-primary">Next Question</button>`
              : `<button type="button" id="quiz-submit-btn" class="btn btn-primary" ${isSubmitting ? 'disabled' : ''}>${isSubmitting ? 'Submitting...' : 'Submit Quiz'}</button>`
          }
        </div>
      </div>
    </article>
  `;

  root.querySelectorAll('[data-option-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedAnswers.set(q.id, btn.getAttribute('data-option-id'));
      renderQuestion();
    });
  });

  document.getElementById('quiz-prev-btn')?.addEventListener('click', () => {
    if (currentIndex > 0) {
      currentIndex -= 1;
      renderQuestion();
    }
  });

  document.getElementById('quiz-next-btn')?.addEventListener('click', () => {
    if (currentIndex < questions.length - 1) {
      currentIndex += 1;
      renderQuestion();
    }
  });

  document.getElementById('quiz-submit-btn')?.addEventListener('click', handleSubmitQuiz);
}

async function handleSubmitQuiz() {
  if (isSubmitting) return;
  const msgEl = document.getElementById('quiz-validation-msg');

  const unansweredIndices = [];
  questions.forEach((q, idx) => {
    if (!selectedAnswers.has(q.id)) unansweredIndices.push(idx + 1);
  });

  if (unansweredIndices.length > 0) {
    msgEl.innerHTML = `<p class="form-error">Please answer all questions before submitting. Unanswered: Question ${unansweredIndices.join(', ')}.</p>`;
    return;
  }

  isSubmitting = true;
  const submitBtn = document.getElementById('quiz-submit-btn');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Grading...';
  }

  try {
    const answersPayload = questions.map((q) => ({
      question_id: q.id,
      selected_option_id: selectedAnswers.get(q.id),
    }));

    const result = await submitQuizAttempt({
      difficulty,
      answers: answersPayload,
    });

    quizSubmitted = true;
    showToast('Your quiz has been submitted successfully.', 'success');
    const attemptId = result?.attempt_id || result?.id || '';
    window.location.href = `/src/pages/quiz-results/quiz-results.html?attempt=${encodeURIComponent(attemptId)}`;
  } catch (err) {
    isSubmitting = false;
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit Quiz';
    }
    msgEl.innerHTML = `<p class="form-error">${escapeHtml(err.message)}</p>`;
  }
}

initQuizSession();
