import { initPublicPage } from '../../shared/js/app-init.js';
import { buildQuizSummaryData, escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { fetchQuizAttemptDetail, fetchUserQuizAttempts } from '../../shared/js/services/results-service.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

async function initQuizResults() {
  const { authContext } = await initPublicPage({ pageKey: 'quizzes' });
  const root = document.getElementById('quiz-results-root');

  if (!authContext?.user) {
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h1 class="empty-state__title">Sign In Required</h1>
        <p class="empty-state__desc">Sign in to view your graded quiz results and answer reviews.</p>
        <a href="/src/pages/login/login.html" class="btn btn-primary" style="margin-top:8px;">Sign In</a>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  const params = new URLSearchParams(window.location.search);
  let attemptId = params.get('attempt');

  if (!attemptId) {
    const { data: attempts } = await fetchUserQuizAttempts(authContext.user.id);
    if (attempts && attempts.length > 0) {
      attemptId = attempts[0].id;
    }
  }

  if (!attemptId) {
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h1 class="empty-state__title">No Quiz Results Found</h1>
        <p class="empty-state__desc">You have not completed a graded quiz attempt yet.</p>
        <a href="/src/pages/quizzes/quizzes.html" class="btn btn-primary" style="margin-top:8px;">Take a Quiz</a>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  const { attempt, answers, error } = await fetchQuizAttemptDetail(attemptId, authContext.user.id);
  if (error || !attempt) {
    root.innerHTML = `
      <div class="empty-state" data-reveal>
        <h1 class="empty-state__title">Unable to Load Result</h1>
        <p class="empty-state__desc">${escapeHtml(error || 'Attempt record unavailable.')}</p>
      </div>
    `;
    observeRevealElements(root);
    return;
  }

  const summary = buildQuizSummaryData(attempt, answers);

  root.innerHTML = `
    <section class="quiz-summary-shell" data-reveal aria-label="Quiz Summary">
      <div class="quiz-summary-top">
        <div class="quiz-summary-level-wrap">
          <span class="quiz-summary-level">${escapeHtml(summary.formattedLevel.toUpperCase())}</span>
        </div>
        <div class="quiz-summary-body">
          <h1 class="quiz-summary-title">Quiz Summary</h1>
          <p class="quiz-summary-feedback">${escapeHtml(summary.feedback)}</p>
        </div>
      </div>

      <div class="quiz-summary-metrics-grid">
        <div class="quiz-summary-metric-card">
          <div class="quiz-summary-metric-label">Percentage</div>
          <div class="quiz-summary-metric-value">${summary.percentage}%</div>
        </div>
        <div class="quiz-summary-metric-card">
          <div class="quiz-summary-metric-label">Score</div>
          <div class="quiz-summary-metric-value">${summary.correctAnswers} / ${summary.totalQuestions}</div>
        </div>
        <div class="quiz-summary-metric-card">
          <div class="quiz-summary-metric-label">Incorrect</div>
          <div class="quiz-summary-metric-value">${summary.incorrectAnswers}</div>
        </div>
        <div class="quiz-summary-metric-card">
          <div class="quiz-summary-metric-label">Completed</div>
          <div class="quiz-summary-metric-value quiz-summary-metric-value--date">${escapeHtml(summary.completedDateLabel)}</div>
        </div>
      </div>

      <div class="quiz-summary-divider" aria-hidden="true"></div>

      <div class="quiz-summary-footer">
        <div class="quiz-summary-actions-row">
          <a href="/src/pages/explore/explore.html" class="btn btn-secondary">Explore Species</a>
          <a href="${escapeHtml(summary.retryHref)}" class="btn btn-primary">Try Again &rarr;</a>
        </div>
      </div>
    </section>

    <section class="review-list" aria-label="Answer review">
      <h2 data-reveal>Answer Review</h2>
      ${
        answers.length === 0
          ? `<div class="empty-state" data-reveal><p class="empty-state__desc">Individual answer breakdowns are not available for this attempt.</p></div>`
          : answers
              .map((ans, i) => {
                const isCorrect = Boolean(ans.is_correct);
                const questionText =
                  ans.question_text || ans.quiz_questions?.question_text || `Question ${i + 1}`;
                const userAnswerText = ans.selected_option_text || 'No answer recorded';
                const correctAnswerText = ans.correct_option_text || 'Correct answer unavailable';
                const delayAttr = i % 3 > 0 ? ` data-reveal-delay="${i % 3}"` : '';

                return `
                  <article class="review-item ${isCorrect ? 'review-item--correct' : 'review-item--incorrect'}" data-reveal${delayAttr}>
                    <div class="review-item__meta">
                      <div class="review-item__meta-left">
                        <span class="tabular-nums review-item__num">Question ${i + 1}</span>
                        ${
                          ans.species_name
                            ? `<span class="review-item__species">${escapeHtml(ans.species_name)}</span>`
                            : ''
                        }
                      </div>
                      <span class="status-label ${isCorrect ? 'status-label--lc' : 'status-label--cr'} review-item__badge">
                        <span aria-hidden="true">${isCorrect ? '&#10003;' : '&#10005;'}</span>
                        <span>${isCorrect ? 'Correct' : 'Incorrect'}</span>
                      </span>
                    </div>

                    <h3 class="review-item__question">${escapeHtml(questionText)}</h3>

                    <div class="review-answers">
                      <div class="review-answer ${isCorrect ? 'review-answer--user-correct' : 'review-answer--user-incorrect'}">
                        <span class="review-answer__label">Your Answer</span>
                        <div class="review-answer__value">
                          <span class="review-answer__icon" aria-hidden="true">${isCorrect ? '&#10003;' : '&#10005;'}</span>
                          <span>${escapeHtml(userAnswerText)}</span>
                        </div>
                      </div>

                      <div class="review-answer review-answer--correct">
                        <span class="review-answer__label">Correct Answer</span>
                        <div class="review-answer__value">
                          <span class="review-answer__icon" aria-hidden="true">&#10003;</span>
                          <span>${escapeHtml(correctAnswerText)}</span>
                        </div>
                      </div>
                    </div>

                    ${
                      ans.explanation
                        ? `<p class="review-item__explanation"><strong>Explanation:</strong> ${escapeHtml(ans.explanation)}</p>`
                        : ''
                    }
                  </article>
                `;
              })
              .join('')
      }
    </section>
  `;

  observeRevealElements(root);
}

initQuizResults();
