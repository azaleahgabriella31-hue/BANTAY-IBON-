import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml, sanitizeUrl } from '../../shared/js/utils/pure-logic.js';
import { fetchWildlifeLaws } from '../../shared/js/services/laws-service.js';

async function initLawsPage() {
  await initPublicPage({ pageKey: 'laws' });
  const { data, error } = await fetchWildlifeLaws();
  const container = document.getElementById('laws-list');

  if (error) {
    container.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">Unable to Load Wildlife Laws</h2>
        <p class="empty-state__desc">${escapeHtml(error)}</p>
      </div>
    `;
    return;
  }

  if (!data || data.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">No Wildlife Laws Published Yet</h2>
        <p class="empty-state__desc">Published Philippine wildlife legislation records in Supabase will appear here once added.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = data
    .map((law) => {
      const safeUrl = sanitizeUrl(law.source_url);
      return `
        <article class="atlas-panel">
          <div class="meta-line" style="margin-bottom:8px;">
            ${law.republic_act_number ? `<span style="font-weight:600; color:var(--sage);">${escapeHtml(law.republic_act_number)}</span>` : ''}
            ${law.effective_date ? `<span class="meta-sep">&middot;</span><span>Effective ${escapeHtml(law.effective_date)}</span>` : ''}
          </div>
          <h2 style="font-size:1.38rem;">${escapeHtml(law.title)}</h2>
          ${law.summary ? `<p class="prose" style="margin-top:10px; color:var(--muted);">${escapeHtml(law.summary)}</p>` : ''}
          ${
            law.content || law.full_text
              ? `<details class="law-card__details">
                  <summary>Read Full Explanation / Statutory Notes</summary>
                  <div class="law-card__full prose">${escapeHtml(law.content || law.full_text)}</div>
                </details>`
              : ''
          }
          ${
            safeUrl
              ? `<div style="margin-top:14px;">
                  <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-ghost">Official Source &nearr;</a>
                </div>`
              : ''
          }
        </article>
      `;
    })
    .join('');
}

initLawsPage();
