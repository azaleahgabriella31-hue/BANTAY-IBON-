import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { fetchHelpArticles } from '../../shared/js/services/help-service.js';

let articles = [];
let activeTab = 'all';
let query = '';
let loadError = null;

async function initHelpCenter() {
  await initPublicPage({ pageKey: 'help-center' });

  const params = new URLSearchParams(window.location.search);
  const initialTab = String(params.get('tab') || 'all').toLowerCase();
  if (['all', 'faq', 'guide', 'terms', 'privacy'].includes(initialTab)) {
    activeTab = initialTab;
  }

  const tabBtns = document.querySelectorAll('[data-help-tab]');
  const updateTabUi = () => {
    tabBtns.forEach((btn) => {
      const match = btn.getAttribute('data-help-tab') === activeTab;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-selected', match ? 'true' : 'false');
    });
  };
  updateTabUi();

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.getAttribute('data-help-tab');
      updateTabUi();
      renderArticles();
    });
  });

  document.getElementById('help-search').addEventListener('input', (e) => {
    query = e.target.value.trim().toLowerCase();
    renderArticles();
  });

  const res = await fetchHelpArticles();
  articles = res.data || [];
  loadError = res.error;
  renderArticles();
}

function renderArticles() {
  const host = document.getElementById('help-articles-list');
  if (loadError) {
    host.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">Unable to Load Help Center</h2>
        <p class="empty-state__desc">${escapeHtml(loadError)}</p>
      </div>
    `;
    return;
  }

  const filtered = articles.filter((a) => {
    const type = String(a.article_type || 'faq').toLowerCase();
    if (activeTab !== 'all' && type !== activeTab) return false;
    if (query) {
      const text = `${a.title || ''} ${a.category || ''} ${a.content || ''}`.toLowerCase();
      return text.includes(query);
    }
    return true;
  });

  if (filtered.length === 0) {
    host.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">${articles.length === 0 ? 'No Help Articles Published Yet' : 'No Matching Help Articles'}</h2>
        <p class="empty-state__desc">
          ${
            articles.length === 0
              ? 'Published FAQs, usage guides, Terms & Conditions, and Privacy notices from Supabase will appear here.'
              : 'Try a different search keyword or switch Help Center categories.'
          }
        </p>
      </div>
    `;
    return;
  }

  host.innerHTML = filtered
    .map(
      (a) => `
      <article class="atlas-panel">
        <div class="meta-line" style="margin-bottom:6px;">
          <span style="text-transform:uppercase; font-weight:600;">${escapeHtml(a.article_type || 'Guide')}</span>
          ${a.category ? `<span class="meta-sep">&middot;</span><span>${escapeHtml(a.category)}</span>` : ''}
        </div>
        <h2 style="font-size:1.3rem;">${escapeHtml(a.title)}</h2>
        <div class="help-article__content prose">${escapeHtml(a.content || '')}</div>
      </article>
    `
    )
    .join('');
}

initHelpCenter();
