import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { fetchQuizCountsByDifficulty } from '../../shared/js/services/quiz-service.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

async function initQuizzesPage() {
  const { authContext } = await initPublicPage({ pageKey: 'quizzes' });
  const banner = document.getElementById('quizzes-status-banner');

  if (!authContext?.user) {
    banner.innerHTML = `
      <div class="atlas-panel" data-reveal style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <span>Sign in to save your official quiz scores, review answer explanations, and track your learning progress.</span>
        <a href="/src/pages/login/login.html?next=${encodeURIComponent('/src/pages/quizzes/quizzes.html')}" class="btn btn-sm btn-secondary">Sign In</a>
      </div>
    `;
  }

  const { counts, error } = await fetchQuizCountsByDifficulty();
  if (error) {
    banner.innerHTML += `<p class="form-error" style="margin-top:12px;">${escapeHtml(error)}</p>`;
  }
  observeRevealElements(banner);

  ['easy', 'medium', 'hard'].forEach((level) => {
    const el = document.querySelector(`[data-count-for="${level}"]`);
    if (!el) return;
    if (error) {
      el.textContent = 'Question count unavailable';
    } else {
      const n = counts[level] || 0;
      el.textContent = `${n} active ${n === 1 ? 'question' : 'questions'}`;
    }
  });
}

initQuizzesPage();
