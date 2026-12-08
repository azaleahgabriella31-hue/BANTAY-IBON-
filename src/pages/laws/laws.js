import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml, sanitizeUrl } from '../../shared/js/utils/pure-logic.js';
import { fetchWildlifeLaws } from '../../shared/js/services/laws-service.js';
import { observeRevealElements } from '../../shared/js/utils/scroll-reveal.js';

async function initLawsPage() {
  await initPublicPage({ pageKey: 'laws' });
  const { data, error } = await fetchWildlifeLaws();
  const container = document.getElementById('laws-list');

  if (error) {
    container.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">Unable to Load Wildlife Laws</h2>
        <p class="empty-state__desc">${escapeHtml(error)}</p>
      </div>
    `;
    observeRevealElements(container);
    return;
  }

  if (!data || data.length === 0) {
    container.innerHTML = `
      <div class="empty-state" data-reveal>
        <h2 class="empty-state__title">No Wildlife Laws Published Yet</h2>
        <p class="empty-state__desc">Published Philippine wildlife legislation records in Supabase will appear here once added.</p>
      </div>
    `;
    observeRevealElements(container);
    return;
  }

  container.className = 'laws-stack';
  container.innerHTML = data
    .map((law, idx) => {
      const safeUrl = sanitizeUrl(law.source_url);
      const delayAttr = idx % 2 === 1 ? ' data-reveal-delay="1"' : '';
      return `
        <article class="law-card" data-reveal${delayAttr}>
          <div class="law-card__header">
            <div class="meta-line">
              ${law.republic_act_number ? `<span style="font-weight:600; color:var(--text-primary);">${escapeHtml(law.republic_act_number)}</span>` : ''}
              ${law.effective_date ? `<span class="meta-sep">&middot;</span><span>Effective ${escapeHtml(law.effective_date)}</span>` : ''}
            </div>
            <h2 class="law-card__title">${escapeHtml(law.title)}</h2>
            ${law.summary ? `<p class="law-card__summary">${escapeHtml(law.summary)}</p>` : ''}
          </div>
          ${
            law.content || law.full_text
              ? `<details class="law-card__details">
                  <summary>
                    <span>Read Full Explanation / Statutory Notes</span>
                  </summary>
                  <div class="law-card__full prose">${escapeHtml(law.content || law.full_text)}</div>
                </details>`
              : ''
          }
          ${
            safeUrl
              ? `<div class="law-card__actions">
                  <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-ghost">Official Source &nearr;</a>
                </div>`
              : ''
          }
        </article>
      `;
    })
    .join('');

  observeRevealElements(container);
}

initLawsPage();
