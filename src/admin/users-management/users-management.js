import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml, computeRegistrationAnalytics } from '../../shared/js/utils/pure-logic.js';
import { formatAdminDateTime } from '../../shared/js/utils/admin-logic.js';
import { adminListUsersAndAttempts } from '../../shared/js/services/admin-service.js';
import { openModal } from '../../shared/js/components/modal.js';

let allProfiles = [];
let allAttempts = [];
let searchTerm = '';
let rangeFilter = 'all';
let startDate = '';
let endDate = '';
let period = 'daily';

mountAdminShell('users-management', async (mainEl) => {
  mainEl.innerHTML = '<div class="skeleton-card" style="height:260px;"></div>';
  const { users, attempts, error } = await adminListUsersAndAttempts();
  allProfiles = users || [];
  allAttempts = attempts || [];

  mainEl.innerHTML = `
    <header class="admin-header">
      <div class="admin-header__titles">
        <h1>Users &amp; Registration Analytics</h1>
        <p class="admin-header__subtitle">
          Track registered learner growth, review registration trends by period, and inspect individual quiz participation histories.
        </p>
      </div>
    </header>

    ${error ? `<div class="form-error" style="margin-bottom:16px;">${escapeHtml(error)}</div>` : ''}

    <section id="users-kpi-host" class="kpi-strip" aria-label="Registration statistics"></section>

    <div class="admin-toolbar" style="margin-top:20px;">
      <div class="form-group admin-toolbar__search">
        <label class="form-label" for="users-search">Search Users</label>
        <input
          type="search"
          id="users-search"
          class="form-control"
          placeholder="Filter by full name or email address..."
          value="${escapeHtml(searchTerm)}"
        />
      </div>
      <div class="form-group">
        <label class="form-label" for="users-range">Registration Date Filter</label>
        <select id="users-range" class="form-control" style="min-width:190px;">
          <option value="all">All Registrations</option>
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="last7">Last 7 Days</option>
          <option value="last30">Last 30 Days</option>
          <option value="this_month">This Month</option>
          <option value="prev_month">Previous Month</option>
          <option value="custom">Custom Date Range</option>
        </select>
      </div>
      <div id="custom-date-fields" style="display:none; gap:10px; align-items:flex-end; flex-wrap:wrap;">
        <div class="form-group">
          <label class="form-label" for="users-start">Start Date</label>
          <input type="date" id="users-start" class="form-control" />
        </div>
        <div class="form-group">
          <label class="form-label" for="users-end">End Date</label>
          <input type="date" id="users-end" class="form-control" />
        </div>
      </div>
    </div>

    <section class="admin-panel trend-panel" aria-label="Registration trend chart">
      <div class="trend-panel__head">
        <div>
          <h2 class="admin-panel__title">Registration Trend</h2>
          <p class="admin-panel__sub" id="trend-subtitle">Calculated directly from Supabase profile registration timestamps.</p>
        </div>
        <div class="filter-bar" role="group" aria-label="Trend reporting period">
          ${['daily', 'weekly', 'monthly', 'yearly']
            .map(
              (p) => `
            <button type="button" class="filter-btn ${period === p ? 'is-active' : ''}" data-period="${p}" aria-pressed="${period === p}" style="text-transform:capitalize;">
              ${p}
            </button>
          `
            )
            .join('')}
        </div>
      </div>
      <div id="users-trend-host"></div>
    </section>

    <section aria-label="Registered regular user accounts">
      <div class="users-section-head">
        <h2 class="admin-panel__title">Registered Users</h2>
        <span id="users-visible-count" class="form-hint tabular-nums"></span>
      </div>
      <div id="users-table-host"></div>
    </section>
  `;

  document.getElementById('users-search')?.addEventListener('input', (e) => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderAnalyticsAndTable();
  });

  document.getElementById('users-range')?.addEventListener('change', (e) => {
    rangeFilter = e.target.value;
    const customBox = document.getElementById('custom-date-fields');
    if (customBox) customBox.style.display = rangeFilter === 'custom' ? 'flex' : 'none';
    renderAnalyticsAndTable();
  });

  document.getElementById('users-start')?.addEventListener('change', (e) => {
    startDate = e.target.value;
    renderAnalyticsAndTable();
  });
  document.getElementById('users-end')?.addEventListener('change', (e) => {
    endDate = e.target.value;
    renderAnalyticsAndTable();
  });

  document.querySelectorAll('[data-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      period = btn.getAttribute('data-period');
      document.querySelectorAll('[data-period]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderAnalyticsAndTable();
    });
  });

  renderAnalyticsAndTable();
});

function renderAnalyticsAndTable() {
  // Exclude administrator accounts from the regular-user listing
  const regularUsers = allProfiles.filter(
    (u) => String(u.role || 'user').toLowerCase() !== 'admin'
  );

  const analytics = computeRegistrationAnalytics(regularUsers, {
    rangeFilter,
    startDate,
    endDate,
    period,
  });

  const kpiHost = document.getElementById('users-kpi-host');
  if (kpiHost) {
    kpiHost.innerHTML = `
      <article class="kpi-card">
        <div class="kpi-card__label">Total Regular Users</div>
        <div class="kpi-card__value">${analytics.regularUsersCount}</div>
      </article>
      <article class="kpi-card">
        <div class="kpi-card__label">New Today</div>
        <div class="kpi-card__value">${analytics.todayCount}</div>
      </article>
      <article class="kpi-card">
        <div class="kpi-card__label">Last 7 Days</div>
        <div class="kpi-card__value">${analytics.weekCount}</div>
      </article>
      <article class="kpi-card">
        <div class="kpi-card__label">This Month</div>
        <div class="kpi-card__value">${analytics.monthCount}</div>
      </article>
    `;
  }

  const trendHost = document.getElementById('users-trend-host');
  if (trendHost) {
    if (analytics.series.length === 0) {
      trendHost.innerHTML = `
        <div class="empty-state" style="padding:28px;">
          <p class="empty-state__desc">No regular user registrations match the selected date filter.</p>
        </div>
      `;
    } else {
      const visibleSeries = analytics.series.slice(-14);
      const maxCount = Math.max(...visibleSeries.map((s) => s.count), 1);
      trendHost.innerHTML = `
        <div class="trend-chart" role="img" aria-label="User registrations per ${escapeHtml(period)} period">
          ${visibleSeries
            .map((point) => {
              const heightPct = Math.max(8, Math.round((point.count / maxCount) * 100));
              return `
                <div class="trend-bar-col">
                  <div class="trend-bar-count">${point.count}</div>
                  <div class="trend-bar-track">
                    <div class="trend-bar-fill" style="height:${heightPct}%;"></div>
                  </div>
                  <div class="trend-bar-label">${escapeHtml(point.label)}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    }
  }

  const displayUsers = analytics.filteredUsers.filter((u) => {
    if (!searchTerm) return true;
    const hay = `${u.full_name || ''} ${u.email || ''}`.toLowerCase();
    return hay.includes(searchTerm);
  });

  const visibleCountEl = document.getElementById('users-visible-count');
  if (visibleCountEl) {
    visibleCountEl.textContent = `${displayUsers.length} account${displayUsers.length === 1 ? '' : 's'} shown`;
  }

  const tableHost = document.getElementById('users-table-host');
  if (!tableHost) return;

  if (displayUsers.length === 0) {
    tableHost.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-state__title">${regularUsers.length === 0 ? 'No Registered Regular Users Yet' : 'No Matching User Accounts'}</h3>
        <p class="empty-state__desc">Regular user profiles from Supabase will appear here (administrator accounts are excluded).</p>
      </div>
    `;
    return;
  }

  const attemptsByUser = new Map();
  for (const att of allAttempts) {
    if (!attemptsByUser.has(att.user_id)) attemptsByUser.set(att.user_id, []);
    attemptsByUser.get(att.user_id).push(att);
  }

  tableHost.innerHTML = `
    <div class="table-wrap">
      <table class="atlas-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Registered</th>
            <th>Quizzes Attempted</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          ${displayUsers
            .map((u) => {
              const userAttempts = attemptsByUser.get(u.id) || [];
              const displayName = u.full_name || 'Bantay Ibon Member';
              return `
                <tr>
                  <td style="font-weight:600; color:var(--adm-ivory);">${escapeHtml(displayName)}</td>
                  <td>${escapeHtml(u.email || '—')}</td>
                  <td class="tabular-nums">${escapeHtml(formatAdminDateTime(u.created_at))}</td>
                  <td class="tabular-nums">${userAttempts.length}</td>
                  <td>
                    <button type="button" class="btn btn-sm btn-ghost" data-view-user="${escapeHtml(u.id)}" aria-label="View details for ${escapeHtml(displayName)}">View User</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  tableHost.querySelectorAll('[data-view-user]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const user = regularUsers.find((u) => u.id === btn.getAttribute('data-view-user'));
      if (user) openUserDetailsModal(user, attemptsByUser.get(user.id) || []);
    });
  });
}

function openUserDetailsModal(user, userAttempts) {
  let modalDiffFilter = 'all';

  const renderModalContent = () => {
    const filteredAttempts =
      modalDiffFilter === 'all'
        ? userAttempts
        : userAttempts.filter((a) => String(a.difficulty || '').toLowerCase() === modalDiffFilter);

    const regDate = formatAdminDateTime(user.created_at);

    return `
      <div class="user-summary-strip">
        <div>
          <div class="user-summary-item__label">Member Profile</div>
          <div class="user-summary-item__val">${escapeHtml(user.full_name || 'Bantay Ibon Member')}</div>
          <div class="form-hint" style="margin-top:2px;">${escapeHtml(user.email || 'No email')}</div>
        </div>
        <div>
          <div class="user-summary-item__label">Registration &amp; Activity</div>
          <div class="user-summary-item__val tabular-nums">${userAttempts.length} quizzes attempted</div>
          <div class="form-hint tabular-nums" style="margin-top:2px;">Joined ${escapeHtml(regDate)}</div>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:12px;">
        <h4 class="font-serif" style="font-size:1.1rem; color:var(--adm-ivory);">Quiz Participation History</h4>
        <select id="modal-user-diff" class="form-control" style="width:auto; min-height:34px; padding:4px 10px;" aria-label="Filter attempt history by difficulty">
          <option value="all" ${modalDiffFilter === 'all' ? 'selected' : ''}>All Difficulties</option>
          <option value="easy" ${modalDiffFilter === 'easy' ? 'selected' : ''}>Easy</option>
          <option value="medium" ${modalDiffFilter === 'medium' ? 'selected' : ''}>Medium</option>
          <option value="hard" ${modalDiffFilter === 'hard' ? 'selected' : ''}>Hard</option>
        </select>
      </div>

      ${
        filteredAttempts.length === 0
          ? `<div class="empty-state" style="padding:24px;">
              <p class="empty-state__desc">This user has not participated in any matching quizzes yet.</p>
            </div>`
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
                  ${filteredAttempts
                    .map((a) => {
                      const totalQ = Number(a.total_questions || 0);
                      const correct = Number(a.correct_answers ?? a.score ?? 0);
                      const pct = totalQ > 0 ? Math.round((correct / totalQ) * 100) : Number(a.score || 0);
                      const toneClass = pct >= 70 ? 'status-label--lc' : pct >= 40 ? 'status-label--vu' : 'status-label--cr';
                      return `
                        <tr>
                          <td style="text-transform:capitalize;">${escapeHtml(a.difficulty || 'easy')}</td>
                          <td>
                            <span class="status-label ${toneClass} tabular-nums">
                              ${escapeHtml(String(correct))} / ${escapeHtml(String(totalQ || '-'))} (${pct}%)
                            </span>
                          </td>
                          <td class="tabular-nums">${escapeHtml(formatAdminDateTime(a.created_at))}</td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`
      }
    `;
  };

  openModal({
    title: 'User Details',
    bodyHtml: '<div id="user-details-modal-inner"></div>',
  });

  const refreshInner = () => {
    const inner = document.getElementById('user-details-modal-inner');
    if (!inner) return;
    inner.innerHTML = renderModalContent();
    document.getElementById('modal-user-diff')?.addEventListener('change', (e) => {
      modalDiffFilter = e.target.value;
      refreshInner();
    });
  };

  refreshInner();
}
