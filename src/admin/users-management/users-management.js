import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml, computeRegistrationAnalytics } from '../../shared/js/utils/pure-logic.js';
import {
  formatAdminDateTime,
  buildTrendBuckets,
  filterRegularUsers,
  isAdminAccount,
} from '../../shared/js/utils/admin-logic.js';
import { adminListUsersAndAttempts } from '../../shared/js/services/admin-service.js';
import { openModal } from '../../shared/js/components/modal.js';

let allProfiles = [];
let allAttempts = [];
let adminUserIds = [];
let activityCountsByUser = {};
let searchTerm = '';
let rangeFilter = 'all';
let startDate = '';
let endDate = '';
let period = 'monthly'; // Matches reference screenshot default

mountAdminShell('users-management', async (mainEl) => {
  mainEl.innerHTML = '<div class="skeleton-card" style="height:320px;"></div>';
  const {
    users,
    attempts,
    adminUserIds: resolvedAdminIds,
    activityCountsByUser: countsMap,
    error,
  } = await adminListUsersAndAttempts();
  allProfiles = users || [];
  allAttempts = attempts || [];
  adminUserIds = resolvedAdminIds || [];
  activityCountsByUser = countsMap || {};

  const currentMonthSubtitle = new Date().toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  mainEl.innerHTML = `
    <header class="admin-header" style="margin-bottom:24px;">
      <div class="admin-header__titles">
        <h1>Users &amp; Registration Analytics</h1>
        <p class="admin-header__subtitle">
          Track registered learner growth, review registration trends by period, and inspect member activity summaries.
        </p>
      </div>
    </header>

    ${error ? `<div class="form-error" style="margin-bottom:20px;">${escapeHtml(error)}</div>` : ''}

    <div class="analytics-layout">
      <!-- LEFT COLUMN: User Metrics & Directory Filters -->
      <div class="analytics-col">
        <!-- Card 1: User Metrics -->
        <section class="analytics-card" aria-label="User metrics overview">
          <div class="analytics-card__head">
            <h2 class="analytics-card__title">User Metrics</h2>
            <span class="analytics-live-badge">
              <span class="analytics-live-dot" aria-hidden="true"></span>
              Live
            </span>
          </div>

          <div class="analytics-metrics-stack" id="metrics-stack-host">
            <div class="analytics-metric-item">
              <div class="analytics-metric-meta">
                <span class="analytics-metric-name">Total Regular Users</span>
                <span class="analytics-metric-hint">Verified profiles</span>
              </div>
              <span class="analytics-metric-val" id="metric-total-val">—</span>
            </div>
            <div class="analytics-metric-item">
              <div class="analytics-metric-meta">
                <span class="analytics-metric-name">New Today</span>
                <span class="analytics-metric-hint">Since midnight</span>
              </div>
              <span class="analytics-metric-val" id="metric-today-val">—</span>
            </div>
            <div class="analytics-metric-item">
              <div class="analytics-metric-meta">
                <span class="analytics-metric-name">Last 7 Days</span>
                <span class="analytics-metric-hint">Rolling 7d window</span>
              </div>
              <span class="analytics-metric-val" id="metric-week-val">—</span>
            </div>
            <div class="analytics-metric-item">
              <div class="analytics-metric-meta">
                <span class="analytics-metric-name">This Month</span>
                <span class="analytics-metric-hint">${escapeHtml(currentMonthSubtitle)}</span>
              </div>
              <span class="analytics-metric-val" id="metric-month-val">—</span>
            </div>
          </div>
        </section>

        <!-- Card 2: Directory Filters -->
        <section class="analytics-card" aria-label="Directory search and date filters">
          <h2 class="analytics-card__title" style="margin-bottom:16px;">Directory Filters</h2>

          <div style="display:flex; flex-direction:column; gap:16px;">
            <div class="form-group">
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
              <select id="users-range" class="form-control">
                <option value="all" ${rangeFilter === 'all' ? 'selected' : ''}>All Registrations</option>
                <option value="today" ${rangeFilter === 'today' ? 'selected' : ''}>Today</option>
                <option value="yesterday" ${rangeFilter === 'yesterday' ? 'selected' : ''}>Yesterday</option>
                <option value="last7" ${rangeFilter === 'last7' ? 'selected' : ''}>Last 7 Days</option>
                <option value="last30" ${rangeFilter === 'last30' ? 'selected' : ''}>Last 30 Days</option>
                <option value="this_month" ${rangeFilter === 'this_month' ? 'selected' : ''}>This Month</option>
                <option value="prev_month" ${rangeFilter === 'prev_month' ? 'selected' : ''}>Previous Month</option>
                <option value="custom" ${rangeFilter === 'custom' ? 'selected' : ''}>Custom Date Range</option>
              </select>
            </div>

            <div id="custom-date-fields" style="${rangeFilter === 'custom' ? 'display:flex;' : 'display:none;'} flex-direction:column; gap:12px;">
              <div class="form-group">
                <label class="form-label" for="users-start">Start Date</label>
                <input type="date" id="users-start" class="form-control" value="${escapeHtml(startDate)}" />
              </div>
              <div class="form-group">
                <label class="form-label" for="users-end">End Date</label>
                <input type="date" id="users-end" class="form-control" value="${escapeHtml(endDate)}" />
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- RIGHT COLUMN: Registration Trend & Registered Users -->
      <div class="analytics-col">
        <!-- Card 3: Registration Trend -->
        <section class="analytics-card" aria-label="Registration trend stadium chart">
          <div class="analytics-card__head" style="margin-bottom:6px;">
            <div>
              <h2 class="analytics-card__title">Registration Trend</h2>
              <p class="analytics-card__sub">Calculated directly from Supabase profile registration timestamps.</p>
            </div>
            <div class="trend-pill-group" role="group" aria-label="Trend reporting period">
              ${['daily', 'weekly', 'monthly', 'yearly']
                .map(
                  (p) => `
                <button
                  type="button"
                  class="trend-pill-btn ${period === p ? 'is-active' : ''}"
                  data-period="${p}"
                  aria-pressed="${period === p}"
                  style="text-transform:capitalize;"
                >
                  ${p}
                </button>
              `
                )
                .join('')}
            </div>
          </div>

          <div id="trend-chart-host"></div>
        </section>

        <!-- Card 4: Registered Users -->
        <section class="analytics-card" aria-label="Registered users directory">
          <div class="analytics-card__head">
            <h2 class="analytics-card__title">Registered Users</h2>
            <span class="analytics-count-pill" id="users-visible-count">0 accounts shown</span>
          </div>

          <div id="users-list-host"></div>
        </section>
      </div>
    </div>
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

  mainEl.querySelectorAll('[data-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      period = btn.getAttribute('data-period') || 'monthly';
      mainEl.querySelectorAll('[data-period]').forEach((b) => {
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
  const regularUsers = filterRegularUsers(allProfiles, adminUserIds);

  const analytics = computeRegistrationAnalytics(regularUsers, {
    rangeFilter,
    startDate,
    endDate,
    period,
  });

  // Update left metric card values
  const totalValEl = document.getElementById('metric-total-val');
  const todayValEl = document.getElementById('metric-today-val');
  const weekValEl = document.getElementById('metric-week-val');
  const monthValEl = document.getElementById('metric-month-val');

  if (totalValEl) totalValEl.textContent = String(analytics.regularUsersCount);
  if (todayValEl) todayValEl.textContent = String(analytics.todayCount);
  if (weekValEl) weekValEl.textContent = String(analytics.weekCount);
  if (monthValEl) monthValEl.textContent = String(analytics.monthCount);

  // Render stadium capsule trend chart
  const trendHost = document.getElementById('trend-chart-host');
  if (trendHost) {
    const buckets = buildTrendBuckets(analytics.filteredUsers, period);
    const maxCount = Math.max(...buckets.map((b) => b.count), 1);

    trendHost.innerHTML = `
      <div class="trend-chart-box" role="img" aria-label="Registration trend stadium capsule chart">
        ${buckets
          .map((b) => {
            let heightPct = 0;
            if (b.count > 0) {
              heightPct = Math.max(22, Math.round((b.count / maxCount) * 100));
            }
            return `
              <div class="trend-col">
                <span class="trend-count">${b.count}</span>
                <div class="trend-stadium-track">
                  <div class="trend-stadium-fill" style="height:${heightPct}%;"></div>
                </div>
                <span class="trend-label">${escapeHtml(b.label)}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  // Filter regular users for display list
  const displayUsers = analytics.filteredUsers.filter((u) => {
    if (!searchTerm) return true;
    const hay = `${u.full_name || ''} ${u.email || ''}`.toLowerCase();
    return hay.includes(searchTerm);
  });

  const visibleCountEl = document.getElementById('users-visible-count');
  if (visibleCountEl) {
    visibleCountEl.textContent = `${displayUsers.length} account${displayUsers.length === 1 ? '' : 's'} shown`;
  }

  const listHost = document.getElementById('users-list-host');
  if (!listHost) return;

  if (displayUsers.length === 0) {
    listHost.innerHTML = `
      <div class="empty-state" style="padding:36px 20px; border:none; background:transparent;">
        <h3 class="empty-state__title" style="font-size:1.15rem;">${regularUsers.length === 0 ? 'No Registered Regular Users Yet' : 'No Matching User Accounts'}</h3>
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

  listHost.innerHTML = `
    <div class="analytics-users-list">
      ${displayUsers
        .map((u) => {
          const userAttempts = attemptsByUser.get(u.id) || [];
          const userCounts = activityCountsByUser[u.id] || {
            quizzes: userAttempts.length,
            favorites: 0,
            journalEntries: 0,
          };
          const displayName = u.full_name || 'Bantay Ibon Member';
          return `
            <article class="analytics-user-row">
              <div class="analytics-user-row__main">
                <div class="analytics-user-row__title">
                  <span class="analytics-user-status-dot" aria-hidden="true">●</span>
                  <span class="analytics-user-name">${escapeHtml(displayName)}</span>
                </div>
                <div class="analytics-user-email">${escapeHtml(u.email || '—')}</div>
              </div>
              <div class="analytics-user-row__meta">
                <span class="analytics-user-date">${escapeHtml(formatAdminDateTime(u.created_at))}</span>
                <span class="analytics-user-quizzes">Quizzes: ${Number(userCounts.quizzes || 0)}</span>
                <button
                  type="button"
                  class="analytics-user-btn"
                  data-view-user="${escapeHtml(u.id)}"
                  aria-label="View user ${escapeHtml(displayName)}"
                >
                  View User
                </button>
              </div>
            </article>
          `;
        })
        .join('')}
    </div>
  `;

  listHost.querySelectorAll('[data-view-user]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const user = regularUsers.find((u) => u.id === btn.getAttribute('data-view-user'));
      if (!user) return;
      const userAttempts = attemptsByUser.get(user.id) || [];
      const counts = activityCountsByUser[user.id] || {
        quizzes: userAttempts.length,
        favorites: 0,
        journalEntries: 0,
      };
      openUserDetailsModal(user, counts);
    });
  });
}

function openUserDetailsModal(user, counts) {
  const regDate = formatAdminDateTime(user.created_at);
  const quizCount = Number(counts?.quizzes || 0);
  const favoritesCount = Number(counts?.favorites || 0);
  const journalCount = Number(counts?.journalEntries || 0);
  const roleLabel = isAdminAccount(user, adminUserIds) ? 'Administrator' : 'Regular Member';

  openModal({
    title: 'User Details',
    bodyHtml: `
      <div class="user-summary-strip">
        <div>
          <div class="user-summary-item__label">Member Profile</div>
          <div class="user-summary-item__val">${escapeHtml(user.full_name || 'Bantay Ibon Member')}</div>
          <div class="form-hint" style="margin-top:2px;">${escapeHtml(user.email || 'No email')}</div>
        </div>
        <div>
          <div class="user-summary-item__label">Account &amp; Registration</div>
          <div class="user-summary-item__val">${escapeHtml(roleLabel)}</div>
          <div class="form-hint tabular-nums" style="margin-top:2px;">Joined ${escapeHtml(regDate)}</div>
        </div>
      </div>

      <div class="user-activity-section">
        <h4 class="font-serif user-activity-heading">Member Activity</h4>
        <div class="user-activity-stats-grid">
          <div class="user-activity-stat-card">
            <span class="user-activity-stat-label">Quizzes Taken</span>
            <span class="user-activity-stat-val tabular-nums">${quizCount}</span>
          </div>
          <div class="user-activity-stat-card">
            <span class="user-activity-stat-label">Saved Favorites</span>
            <span class="user-activity-stat-val tabular-nums">${favoritesCount}</span>
          </div>
          <div class="user-activity-stat-card">
            <span class="user-activity-stat-label">Journal Entries</span>
            <span class="user-activity-stat-val tabular-nums">${journalCount}</span>
          </div>
        </div>
      </div>
    `,
  });
}
