import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { adminListQuizAttempts, adminGetAttemptDetails } from '../../shared/js/services/admin-service.js';
import { openModal } from '../../shared/js/components/modal.js';

let attempts = [];
let searchQuery = '';
let diffFilter = 'all';
let dateFilter = '';

mountAdminShell('results-management', async (mainEl) => {
  mainEl.innerHTML = '<div class="skeleton-card" style="height:260px;"></div>';
  const { data, error } = await adminListQuizAttempts();
  attempts = data || [];

  mainEl.innerHTML = `
    <div class="admin-header">
      <div>
        <p class="eyebrow">Assessment Records</p>
        <h1>Quiz Results Management</h1>
      </div>
    </div>

    ${error ? `<div class="form-error" style="margin-bottom:16px;">${escapeHtml(error)}</div>` : ''}

    <div class="admin-toolbar">
      <input type="search" id="results-search" class="form-control" style="flex:1 1 240px;" placeholder="Search by user name, email, or attempt ID..." value="${escapeHtml(searchQuery)}" />
      <select id="results-diff" class="form-control" style="width:auto; min-width:160px;">
        <option value="all">All Difficulties</option>
        <option value="easy">Easy</option>
        <option value="medium">Medium</option>
        <option value="hard">Hard</option>
      </select>
      <input type="date" id="results-date" class="form-control" style="width:auto;" aria-label="Filter by completion date" />
    </div>

    <div id="results-table-host"></div>
  `;

  document.getElementById('results-search')?.addEventListener('input', (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    renderTable();
  });
  document.getElementById('results-diff')?.addEventListener('change', (e) => {
    diffFilter = e.target.value;
    renderTable();
  });
  document.getElementById('results-date')?.addEventListener('change', (e) => {
    dateFilter = e.target.value;
    renderTable();
  });

  renderTable();
});

function renderTable() {
  const host = document.getElementById('results-table-host');
  if (!host) return;

  const filtered = attempts.filter((a) => {
    if (diffFilter !== 'all' && String(a.difficulty || '').toLowerCase() !== diffFilter) return false;
    if (dateFilter) {
      const isoDay = a.created_at ? new Date(a.created_at).toISOString().slice(0, 10) : '';
      if (isoDay !== dateFilter) return false;
    }
    if (searchQuery) {
      const userLabel = `${a.profiles?.full_name || ''} ${a.profiles?.email || ''} ${a.user_id || ''} ${a.id || ''}`.toLowerCase();
      if (!userLabel.includes(searchQuery)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    host.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">${attempts.length === 0 ? 'No Quiz Attempts Recorded' : 'No Matching Attempts'}</h2>
        <p class="empty-state__desc">Completed user quiz attempts from Supabase will appear here.</p>
      </div>
    `;
    return;
  }

  host.innerHTML = `
    <div class="table-wrap">
      <table class="atlas-table">
        <thead>
          <tr>
            <th>User</th>
            <th>Difficulty</th>
            <th>Score</th>
            <th>Completed</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((a) => {
              const userDisplay = a.profiles?.full_name || a.profiles?.email || a.user_id || 'Registered User';
              const totalQ = Number(a.total_questions || 0);
              const correct = Number(a.correct_answers ?? a.score ?? 0);
              const pct = totalQ > 0 ? Math.round((correct / totalQ) * 100) : Number(a.score || 0);
              return `
                <tr>
                  <td>
                    <div style="font-weight:600;">${escapeHtml(userDisplay)}</div>
                    ${a.profiles?.email ? `<div class="form-hint">${escapeHtml(a.profiles.email)}</div>` : ''}
                  </td>
                  <td style="text-transform:capitalize;">${escapeHtml(a.difficulty || 'easy')}</td>
                  <td class="tabular-nums">${escapeHtml(String(correct))} / ${escapeHtml(String(totalQ || '-'))} (${pct}%)</td>
                  <td class="tabular-nums">${escapeHtml(new Date(a.created_at).toLocaleString())}</td>
                  <td>
                    <button type="button" class="btn btn-sm btn-ghost" data-view-attempt="${escapeHtml(a.id)}">View Details</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  host.querySelectorAll('[data-view-attempt]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const attempt = attempts.find((a) => a.id === btn.getAttribute('data-view-attempt'));
      if (!attempt) return;
      openAttemptModal(attempt);
    });
  });
}

async function openAttemptModal(attempt) {
  openModal({
    title: 'Quiz Attempt Details',
    bodyHtml: '<p class="form-hint">Loading recorded attempt responses from Supabase...</p>',
  });

  const { data: answers, error } = await adminGetAttemptDetails(attempt.id);
  const body = document.querySelector('.atlas-modal__body');
  if (!body) return;

  const userDisplay = attempt.profiles?.full_name || attempt.profiles?.email || attempt.user_id || 'User';
  const totalQ = Number(attempt.total_questions || 0);
  const correct = Number(attempt.correct_answers ?? attempt.score ?? 0);

  body.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px; margin-bottom:18px;">
      <div class="kpi-card">
        <div class="kpi-card__label">Participant</div>
        <div style="font-weight:600; margin-top:4px;">${escapeHtml(userDisplay)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__label">Result (${escapeHtml(attempt.difficulty || 'easy')})</div>
        <div style="font-weight:600; margin-top:4px;" class="tabular-nums">${escapeHtml(String(correct))} / ${escapeHtml(String(totalQ || '-'))}</div>
      </div>
    </div>

    ${error ? `<div class="form-error">${escapeHtml(error)}</div>` : ''}

    <div style="display:flex; flex-direction:column; gap:10px;">
      ${
        answers.length === 0
          ? '<p class="form-hint">No individual question response rows were recorded for this attempt.</p>'
          : answers
              .map(
                (ans, i) => `
              <div class="attempt-answer-item">
                <div style="display:flex; justify-content:space-between; gap:8px; align-items:center;">
                  <strong>Question ${i + 1}</strong>
                  <span class="status-label ${ans.is_correct ? 'status-label--lc' : 'status-label--cr'}">
                    ${ans.is_correct ? 'Correct' : 'Incorrect'}
                  </span>
                </div>
                <p style="margin-top:6px; font-size:0.9rem; font-weight:600;">${escapeHtml(ans.question_text || ans.quiz_questions?.question_text || 'Question record')}</p>
                <p style="margin-top:4px; font-size:0.84rem; color:var(--muted);">
                  User answer: <strong>${escapeHtml(ans.selected_option_text || 'No answer recorded')}</strong>
                </p>
                ${
                  ans.correct_option_text
                    ? `<p style="margin-top:2px; font-size:0.84rem; color:var(--success-ink);">Correct answer: <strong>${escapeHtml(ans.correct_option_text)}</strong></p>`
                    : ''
                }
              </div>
            `
              )
              .join('')
      }
    </div>
  `;
}
