import { mountAdminShell } from '../admin-shell.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { computeAdminArchiveSummary } from '../../shared/js/utils/admin-logic.js';
import { fetchDashboardOverviewStats } from '../../shared/js/services/admin-service.js';
import { renderStatusLabel } from '../../shared/js/components/status-badge.js';

mountAdminShell('dashboard', async (mainEl) => {
  mainEl.innerHTML = `
    <div class="kpi-strip kpi-strip--3" aria-hidden="true">
      <div class="skeleton-card" style="height:112px;"></div>
      <div class="skeleton-card" style="height:112px;"></div>
      <div class="skeleton-card" style="height:112px;"></div>
    </div>
    <div class="skeleton-card" style="height:280px; margin-top:24px;"></div>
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
        <a href="/src/admin/species-management/species-management.html" class="btn btn-ivory btn-sm">Manage Species</a>
      </div>
    </header>

    <section class="kpi-strip kpi-strip--3" aria-label="Database summary metrics">
      <article class="kpi-card">
        <div class="kpi-card__label">Published Species</div>
        <div class="kpi-card__value">${fmt(stats.publishedSpecies)}</div>
        <div class="kpi-card__meta">
          ${fmt(stats.totalSpecies)} total records · ${summary.draftSpecies} draft${summary.draftSpecies === 1 ? '' : 's'}
        </div>
      </article>
      <article class="kpi-card">
        <div class="kpi-card__label">Registered Users</div>
        <div class="kpi-card__value">${fmt(stats.totalUsers)}</div>
        <div class="kpi-card__meta">Community accounts &amp; learners</div>
      </article>
      <article class="kpi-card">
        <div class="kpi-card__label">Quiz Questions</div>
        <div class="kpi-card__value">${fmt(stats.totalQuizQuestions)}</div>
        <div class="kpi-card__meta">Easy, Medium &amp; Hard bank</div>
      </article>
    </section>

    <div class="admin-split-grid">
      <section class="admin-panel admin-panel--flush" aria-labelledby="overview-species-heading">
        <div class="admin-panel__header">
          <div>
            <h2 class="admin-panel__title" id="overview-species-heading">Recent Species Records</h2>
            <p class="admin-panel__sub">Latest avian entries in the Philippine biodiversity archive.</p>
          </div>
          <a href="/src/admin/species-management/species-management.html" class="btn btn-sm btn-ghost">Open Species Archive</a>
        </div>
        ${
          stats.recentSpecies.length === 0
            ? '<div style="padding:28px 24px;"><p class="form-hint">No species records stored in Supabase yet.</p></div>'
            : `<div class="overview-species-list">
                ${stats.recentSpecies
                  .map(
                    (sp) => `
                  <div class="overview-species-row">
                    <div>
                      <div class="overview-species-row__name">${escapeHtml(sp.common_name || 'Untitled Species')}</div>
                      <div class="overview-species-row__sci">${escapeHtml(sp.scientific_name || '')}</div>
                    </div>
                    <div class="overview-species-row__badges">
                      ${renderStatusLabel(sp.conservation_status)}
                      <span class="status-label ${sp.is_published ? 'status-label--lc' : 'status-label--neutral'}">
                        ${sp.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>`
        }
      </section>

      <section class="admin-panel admin-panel--flush" aria-labelledby="overview-library-heading">
        <div class="admin-panel__header">
          <div>
            <h2 class="admin-panel__title" id="overview-library-heading">Archive &amp; Content Library</h2>
            <p class="admin-panel__sub">${summary.totalLibraryItems} published &amp; draft entries across 4 modules.</p>
          </div>
        </div>
        <div class="admin-directory-list">
          ${directoryItems
            .map(
              (item) => `
            <a href="${item.href}" class="admin-directory-row">
              <div>
                <div class="admin-directory-row__title">${escapeHtml(item.title)}</div>
                <div class="admin-directory-row__desc">${escapeHtml(item.desc)}</div>
              </div>
              <div class="admin-directory-row__right">
                <span class="admin-directory-row__count">${escapeHtml(item.count)}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="color:var(--adm-sage-gray);" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
              </div>
            </a>
          `
            )
            .join('')}
        </div>
      </section>
    </div>
  `;
});
