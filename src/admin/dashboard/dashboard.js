import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import {
  ALLOWED_ADMIN_SPECIES_STATUSES,
  computeAdminArchiveSummary,
  filterAdminSpecies,
} from '../../shared/js/utils/admin-logic.js';
import { fetchDashboardOverviewStats, fetchRegularUsersCount } from '../../shared/js/services/admin-service.js';
import { renderStatusLabel } from '../../shared/js/components/status-badge.js';
import supabase from '../../shared/js/supabase.js';

let activeStatusFilter = 'all';
let overviewSubscriptionsBound = false;

mountAdminShell('dashboard', async (mainEl) => {
  mainEl.innerHTML = `
    <div class="overview-kpi-grid" aria-hidden="true">
      <div class="skeleton-card" style="height:98px;"></div>
      <div class="skeleton-card" style="height:98px;"></div>
      <div class="skeleton-card" style="height:98px;"></div>
    </div>
    <div class="overview-lib-grid" style="margin-top:32px;" aria-hidden="true">
      <div class="skeleton-card" style="height:144px;"></div>
      <div class="skeleton-card" style="height:144px;"></div>
      <div class="skeleton-card" style="height:144px;"></div>
      <div class="skeleton-card" style="height:144px;"></div>
    </div>
    <div class="skeleton-card" style="height:320px; margin-top:24px;"></div>
  `;

  const stats = await fetchDashboardOverviewStats();
  const summary = computeAdminArchiveSummary(stats);
  const fmt = (val) => (val === null || val === undefined ? 'Restricted' : String(val));

  const directoryItems = [
    {
      title: 'Conservation Guides',
      desc: 'Habitat protection & ecological recovery articles',
      count: fmt(stats.totalConservation),
      href: '/src/admin/conservation-management/conservation-management.html',
    },
    {
      title: 'Emergency Contacts',
      desc: 'Verified DENR & wildlife rescue directories',
      count: fmt(stats.totalContacts),
      href: '/src/admin/contacts-management/contacts-management.html',
    },
    {
      title: 'Wildlife Laws',
      desc: 'Philippine statutes and Republic Act references',
      count: fmt(stats.totalLaws),
      href: '/src/admin/laws-management/laws-management.html',
    },
    {
      title: 'Help Center Articles',
      desc: 'FAQs, usage guides, terms & privacy notices',
      count: fmt(stats.totalHelp),
      href: '/src/admin/help-management/help-management.html',
    },
  ];

  const statusTabs = [
    { key: 'all', label: 'All' },
    ...ALLOWED_ADMIN_SPECIES_STATUSES.map((status) => ({ key: status, label: status })),
  ];

  mainEl.innerHTML = `
    <header class="admin-header">
      <div class="admin-header__titles">
        <h1>Bantay Ibon Overview</h1>
        <p class="admin-header__subtitle">
          Monitor live Philippine avian biodiversity records, quiz bank coverage, and conservation reference libraries.
        </p>
      </div>
      <div class="admin-header__actions">
        <a href="/src/admin/users-management/users-management.html" class="btn btn-ghost btn-sm">Users &amp; Analytics</a>
      </div>
    </header>

    <section class="overview-kpi-grid" aria-label="Database summary metrics">
      <article class="overview-kpi-card">
        <div class="overview-kpi-card__meta">
          <div class="overview-kpi-card__label">Published Species</div>
          <div class="overview-kpi-card__sub">
            ${fmt(stats.totalSpecies)} total records · ${summary.draftSpecies} draft${summary.draftSpecies === 1 ? '' : 's'}
          </div>
        </div>
        <div class="overview-kpi-card__value">${fmt(stats.publishedSpecies)}</div>
      </article>

      <article class="overview-kpi-card">
        <div class="overview-kpi-card__meta">
          <div class="overview-kpi-card__label">Registered Users</div>
          <div class="overview-kpi-card__sub">Community accounts &amp; learners</div>
        </div>
        <div class="overview-kpi-card__value" id="overview-registered-users-count">${fmt(stats.totalUsers)}</div>
      </article>

      <article class="overview-kpi-card">
        <div class="overview-kpi-card__meta">
          <div class="overview-kpi-card__label">Quiz Questions</div>
          <div class="overview-kpi-card__sub">Easy, Medium &amp; Hard bank</div>
        </div>
        <div class="overview-kpi-card__value">${fmt(stats.totalQuizQuestions)}</div>
      </article>
    </section>

    <section class="overview-library-section" aria-labelledby="overview-library-heading">
      <div class="overview-section-head">
        <h2 class="overview-section-title" id="overview-library-heading">Archive &amp; Content Library</h2>
        <p class="overview-section-sub">
          ${summary.totalLibraryItems} published &amp; draft entries across 4 modules.
        </p>
      </div>

      <div class="overview-lib-grid">
        ${directoryItems
          .map(
            (item) => `
          <a href="${item.href}" class="overview-lib-card">
            <div class="overview-lib-card__top">
              <span class="overview-lib-card__count">${escapeHtml(item.count)}</span>
              <span class="overview-lib-card__arrow" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
              </span>
            </div>
            <div class="overview-lib-card__title">${escapeHtml(item.title)}</div>
            <div class="overview-lib-card__desc">${escapeHtml(item.desc)}</div>
          </a>
        `
          )
          .join('')}
      </div>
    </section>

    <section class="overview-recent-panel" aria-labelledby="overview-species-heading">
      <div class="overview-recent-panel__header">
        <div>
          <h2 class="overview-recent-panel__title" id="overview-species-heading">Recent Species Records</h2>
          <p class="overview-recent-panel__sub">Latest avian entries in the Philippine biodiversity archive.</p>
        </div>

        <div class="overview-recent-panel__controls">
          <div class="overview-filter-pills" role="group" aria-label="Filter recent species by conservation status">
            ${statusTabs
              .map(
                (tab) => `
              <button
                type="button"
                class="overview-filter-pill ${activeStatusFilter === tab.key ? 'is-active' : ''}"
                data-overview-status="${escapeHtml(tab.key)}"
                aria-pressed="${activeStatusFilter === tab.key ? 'true' : 'false'}"
              >
                ${escapeHtml(tab.label)}
              </button>
            `
              )
              .join('')}
          </div>
          <a href="/src/admin/species-management/species-management.html" class="overview-archive-btn">
            Open Species Archive
          </a>
        </div>
      </div>

      <div id="overview-species-list-host"></div>
    </section>
  `;

  function renderRecentSpeciesList() {
    const listHost = document.getElementById('overview-species-list-host');
    if (!listHost) return;

    const allRecent = Array.isArray(stats.recentSpecies) ? stats.recentSpecies : [];
    const matching = filterAdminSpecies(allRecent, { statusFilter: activeStatusFilter }).slice(0, 5);

    if (allRecent.length === 0) {
      listHost.innerHTML = `
        <div class="overview-species-empty">
          <p class="form-hint">No species records stored in Supabase yet.</p>
        </div>
      `;
      return;
    }

    if (matching.length === 0) {
      listHost.innerHTML = `
        <div class="overview-species-empty">
          <p class="form-hint">No recent species match "${escapeHtml(activeStatusFilter)}".</p>
          <button type="button" id="overview-reset-status-btn" class="btn btn-sm btn-ghost">Show All Recent Species</button>
        </div>
      `;
      document.getElementById('overview-reset-status-btn')?.addEventListener('click', () => {
        activeStatusFilter = 'all';
        syncFilterButtons();
        renderRecentSpeciesList();
      });
      return;
    }

    listHost.innerHTML = `
      <div class="overview-species-list">
        ${matching
          .map(
            (sp) => `
          <a
            href="/src/admin/species-management/species-management.html?edit=${encodeURIComponent(sp.id)}"
            class="overview-species-row"
          >
            <div class="overview-species-row__main">
              <span class="overview-species-row__name">${escapeHtml(sp.common_name || 'Untitled Species')}</span>
              ${sp.scientific_name ? `<span class="overview-species-row__sci">${escapeHtml(sp.scientific_name)}</span>` : ''}
            </div>
            <div class="overview-species-row__badges">
              ${renderStatusLabel(sp.conservation_status)}
              <span class="status-label ${sp.is_published ? 'status-label--lc' : 'status-label--neutral'}">
                ${sp.is_published ? 'Published' : 'Draft'}
              </span>
              <span class="overview-species-row__chevron" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
              </span>
            </div>
          </a>
        `
          )
          .join('')}
      </div>
    `;
  }

  function syncFilterButtons() {
    mainEl.querySelectorAll('[data-overview-status]').forEach((btn) => {
      const isMatch = btn.getAttribute('data-overview-status') === activeStatusFilter;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });
  }

  mainEl.querySelectorAll('[data-overview-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeStatusFilter = btn.getAttribute('data-overview-status') || 'all';
      syncFilterButtons();
      renderRecentSpeciesList();
    });
  });

  renderRecentSpeciesList();

  async function refreshRegularUsersCount() {
    const countEl = document.getElementById('overview-registered-users-count');
    if (!countEl) return;
    const latestCount = await fetchRegularUsersCount();
    if (latestCount !== null && countEl.isConnected) {
      countEl.textContent = fmt(latestCount);
    }
  }

  if (!overviewSubscriptionsBound) {
    overviewSubscriptionsBound = true;

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        refreshRegularUsersCount();
      }
    });

    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        refreshRegularUsersCount();
      }
    });

    try {
      const channel = supabase
        .channel('overview-regular-users-count')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
          refreshRegularUsersCount();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_users' }, () => {
          refreshRegularUsersCount();
        })
        .subscribe();

      window.addEventListener('pagehide', () => {
        try {
          supabase.removeChannel(channel);
        } catch {
          // Ignore cleanup errors on unload
        }
      });
    } catch {
      // Realtime optional fallback: visibilitychange and pageshow still refresh the count
    }
  }
});
