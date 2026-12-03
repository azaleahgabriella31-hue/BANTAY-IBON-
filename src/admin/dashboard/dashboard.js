import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { fetchDashboardOverviewStats } from '../../shared/js/services/admin-service.js';

mountAdminShell('dashboard', async (mainEl) => {
  mainEl.innerHTML = '<div class="skeleton-card" style="height:220px;"></div>';
  const stats = await fetchDashboardOverviewStats();

  const fmt = (val) => (val === null || val === undefined ? 'Restricted' : String(val));

  mainEl.innerHTML = `
    <div class="admin-header">
      <div>
        <p class="eyebrow">Administrator Dashboard</p>
        <h1>Bantay Ibon Overview</h1>
      </div>
      <a href="/src/admin/species-management/species-management.html" class="btn btn-primary btn-sm">Manage Species</a>
    </div>

    <section class="kpi-strip" aria-label="Database summary metrics">
      <div class="kpi-card">
        <div class="kpi-card__label">Published Species</div>
        <div class="kpi-card__value">${fmt(stats.publishedSpecies)}</div>
        <div class="form-hint tabular-nums">Total records: ${fmt(stats.totalSpecies)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__label">Quiz Questions</div>
        <div class="kpi-card__value">${fmt(stats.totalQuizQuestions)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__label">Registered Users</div>
        <div class="kpi-card__value">${fmt(stats.totalUsers)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__label">Quiz Attempts</div>
        <div class="kpi-card__value">${fmt(stats.totalQuizAttempts)}</div>
      </div>
    </section>

    <section class="kpi-strip" style="margin-top:16px;" aria-label="Content library summary">
      <div class="kpi-card">
        <div class="kpi-card__label">Conservation Guides</div>
        <div class="kpi-card__value">${fmt(stats.totalConservation)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__label">Emergency Contacts</div>
        <div class="kpi-card__value">${fmt(stats.totalContacts)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__label">Wildlife Laws</div>
        <div class="kpi-card__value">${fmt(stats.totalLaws)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__label">Help Articles</div>
        <div class="kpi-card__value">${fmt(stats.totalHelp)}</div>
      </div>
    </section>

    <section class="atlas-panel" style="margin-top:28px;">
      <h2 style="font-size:1.3rem; margin-bottom:14px;">Recent Quiz Activity</h2>
      ${
        stats.recentAttempts.length === 0
          ? '<p class="form-hint">No quiz attempts recorded in Supabase yet.</p>'
          : `<div class="table-wrap">
              <table class="atlas-table">
                <thead>
                  <tr>
                    <th>Difficulty</th>
                    <th>Score</th>
                    <th>Completed</th>
                  </tr>
                </thead>
                <tbody>
                  ${stats.recentAttempts
                    .map(
                      (a) => `
                    <tr>
                      <td style="text-transform:capitalize;">${escapeHtml(a.difficulty || 'Easy')}</td>
                      <td class="tabular-nums">${escapeHtml(String(a.correct_answers ?? a.score ?? 0))} / ${escapeHtml(String(a.total_questions ?? '-'))}</td>
                      <td class="tabular-nums">${escapeHtml(new Date(a.created_at).toLocaleString())}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    </section>
  `;
});
