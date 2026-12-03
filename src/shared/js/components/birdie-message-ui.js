import { escapeHtml, sanitizeUrl } from '../utils/pure-logic.js';

function formatConfidenceLabel(level) {
  const clean = String(level || '').trim().toLowerCase();
  if (clean === 'high') return 'High confidence';
  if (clean === 'moderate') return 'Moderate confidence';
  if (clean === 'low') return 'Low confidence';
  return 'Uncertain';
}

function buildIdentificationCard(id) {
  const wrapper = document.createElement('section');
  wrapper.className = 'ai-id-card';
  wrapper.setAttribute('aria-label', 'Bird identification summary');

  const isNonBird = id.containsBird === false;
  const isVerifiedDb = id.databaseVerification === 'verified_database_match';

  let badgeClass = 'ai-id-card__badge--external';
  let badgeText = 'AI Knowledge · Not in Local Database';
  if (isNonBird) {
    badgeClass = 'ai-id-card__badge--warn';
    badgeText = 'No Bird Detected';
  } else if (isVerifiedDb) {
    badgeClass = 'ai-id-card__badge--verified';
    badgeText = 'Verified in Bantay Ibon Database';
  }

  const safeProfileUrl = id.detailUrl ? sanitizeUrl(id.detailUrl) : null;
  const safeThumbUrl = id.imageUrl ? sanitizeUrl(id.imageUrl) : null;
  const traits = Array.isArray(id.observedTraits) ? id.observedTraits.slice(0, 8) : [];
  const candidates = Array.isArray(id.candidateMatches) ? id.candidateMatches.slice(0, 3) : [];
  const similar = Array.isArray(id.similarSpecies) ? id.similarSpecies.slice(0, 4) : [];

  const showUncertaintyBanner =
    Boolean(id.uncertaintyNote) ||
    id.imageQuality === 'blurry_or_distant' ||
    id.imageQuality === 'partially_obscured';

  const uncertaintyText =
    id.uncertaintyNote ||
    (id.imageQuality === 'blurry_or_distant'
      ? 'Image appears blurry or distant — species match is tentative and cannot be treated as 100% certain.'
      : id.imageQuality === 'partially_obscured'
        ? 'Bird features are partially obscured in this photograph — consider candidate species below.'
        : '');

  const confidenceLine = !isNonBird
    ? `${formatConfidenceLabel(id.confidenceLevel)}${
        id.confidencePercent > 0 ? ` (~${id.confidencePercent}%)` : ''
      } · Not 100% certain`
    : '';

  wrapper.innerHTML = `
    <div class="ai-id-card__header">
      <span class="ai-id-card__badge ${badgeClass}">${escapeHtml(badgeText)}</span>
      ${
        !isNonBird && id.conservationStatus
          ? `<span class="ai-id-card__status">${escapeHtml(id.conservationStatus)}</span>`
          : ''
      }
    </div>

    ${
      isNonBird
        ? `
          <div class="ai-id-card__notice">
            <strong>Unable to identify a bird from this image.</strong>
            ${uncertaintyText ? `<p>${escapeHtml(uncertaintyText)}</p>` : ''}
          </div>
        `
        : `
          <div class="ai-id-card__identity">
            ${
              safeThumbUrl
                ? `<img src="${escapeHtml(safeThumbUrl)}" alt="${escapeHtml(id.commonName || 'Matched bird')}" class="ai-id-card__thumb" loading="lazy" />`
                : ''
            }
            <div class="ai-id-card__titles">
              <h3 class="ai-id-card__title">${escapeHtml(id.commonName || 'Unidentified Bird')}</h3>
              ${
                id.scientificName
                  ? `<p class="ai-id-card__sci">${escapeHtml(id.scientificName)}</p>`
                  : ''
              }
              ${confidenceLine ? `<p class="ai-id-card__conf">${escapeHtml(confidenceLine)}</p>` : ''}
            </div>
          </div>

          ${
            showUncertaintyBanner && uncertaintyText
              ? `<div class="ai-id-card__notice">${escapeHtml(uncertaintyText)}</div>`
              : ''
          }
        `
    }

    ${
      traits.length > 0
        ? `
          <div class="ai-id-card__block">
            <p class="ai-id-card__section-label">Key Visual Features Observed</p>
            <ul class="ai-id-card__traits">
              ${traits.map((t) => `<li class="ai-id-card__trait">${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>
        `
        : ''
    }

    ${
      !isNonBird && id.philippineContext
        ? `
          <div class="ai-id-card__block">
            <p class="ai-id-card__section-label">Philippine Context &amp; Range</p>
            <p class="ai-id-card__copy">${escapeHtml(id.philippineContext)}</p>
          </div>
        `
        : ''
    }

    ${
      !isNonBird && candidates.length > 0
        ? `
          <div class="ai-id-card__block">
            <p class="ai-id-card__section-label">Likely Candidate Species</p>
            <ul class="ai-id-card__sublist">
              ${candidates
                .map((c) => {
                  const cUrl = c.detailUrl ? sanitizeUrl(c.detailUrl) : null;
                  const cName = cUrl
                    ? `<a href="${escapeHtml(cUrl)}">${escapeHtml(c.commonName)}</a>`
                    : `<strong>${escapeHtml(c.commonName)}</strong>`;
                  const cSci = c.scientificName ? ` <em>(${escapeHtml(c.scientificName)})</em>` : '';
                  const cConf = c.confidenceLevel ? ` · ${escapeHtml(c.confidenceLevel)}` : '';
                  const cWhy = [c.whyPossible, c.keyDifference].filter(Boolean).join(' — ');
                  return `<li class="ai-id-card__subitem"><div>${cName}${cSci}<span class="ai-id-card__submeta">${cConf}</span></div>${cWhy ? `<p>${escapeHtml(cWhy)}</p>` : ''}</li>`;
                })
                .join('')}
            </ul>
          </div>
        `
        : ''
    }

    ${
      !isNonBird && similar.length > 0
        ? `
          <div class="ai-id-card__block">
            <p class="ai-id-card__section-label">Similar Lookalike Species</p>
            <ul class="ai-id-card__sublist">
              ${similar
                .map((s) => {
                  const sUrl = s.detailUrl ? sanitizeUrl(s.detailUrl) : null;
                  const sName = sUrl
                    ? `<a href="${escapeHtml(sUrl)}">${escapeHtml(s.commonName)}</a>`
                    : `<strong>${escapeHtml(s.commonName)}</strong>`;
                  const sSci = s.scientificName ? ` <em>(${escapeHtml(s.scientificName)})</em>` : '';
                  return `<li class="ai-id-card__subitem"><div>${sName}${sSci}</div>${s.distinction ? `<p>${escapeHtml(s.distinction)}</p>` : ''}</li>`;
                })
                .join('')}
            </ul>
          </div>
        `
        : ''
    }

    ${
      safeProfileUrl
        ? `<div class="ai-id-card__footer"><a href="${escapeHtml(safeProfileUrl)}" class="ai-action-link ai-id-card__cta">View Bantay Ibon Species Profile <span aria-hidden="true">→</span></a></div>`
        : ''
    }
  `;

  wrapper.querySelectorAll('img').forEach((img) => {
    img.addEventListener('error', () => {
      img.style.display = 'none';
    });
  });

  return wrapper;
}

/**
 * Renders Birdie's structured bird identification card, species preview cards, action links,
 * and 2-3 follow-up suggestions inside an assistant message bubble.
 */
export function renderBirdieMessageExtras(assistantBubble, meta = {}, onFollowUpSelect = null) {
  if (!assistantBubble) return;

  const existing = assistantBubble.querySelector('.ai-msg__extras');
  if (existing) existing.remove();

  const identification = meta.identification || null;
  const rawSpeciesCards = Array.isArray(meta.speciesCards) ? meta.speciesCards.slice(0, 2) : [];
  const speciesCards = identification?.speciesId
    ? rawSpeciesCards.filter((c) => c.id !== identification.speciesId)
    : rawSpeciesCards;
  const actions = Array.isArray(meta.actions) ? meta.actions.slice(0, 3) : [];
  const followUps = Array.isArray(meta.followUps) ? meta.followUps.slice(0, 3) : [];

  if (!identification && speciesCards.length === 0 && actions.length === 0 && followUps.length === 0) {
    return;
  }

  const extras = document.createElement('div');
  extras.className = 'ai-msg__extras';

  if (identification) {
    extras.appendChild(buildIdentificationCard(identification));
  }

  if (speciesCards.length > 0) {
    const cardsHtml = speciesCards
      .map((card) => {
        const safeHref = sanitizeUrl(card.detailUrl) || '/src/pages/explore/explore.html';
        const safeImg = sanitizeUrl(card.imageUrl);
        const metaLine = [card.conservationStatus, card.habitat].filter(Boolean).join(' · ');
        return `
          <a href="${escapeHtml(safeHref)}" class="ai-species-card">
            ${
              safeImg
                ? `<img src="${escapeHtml(safeImg)}" alt="${escapeHtml(card.imageAlt || card.commonName)}" class="ai-species-card__img" loading="lazy" />`
                : ''
            }
            <div class="ai-species-card__body">
              <div class="ai-species-card__title">${escapeHtml(card.commonName)}</div>
              ${
                card.scientificName
                  ? `<div class="ai-species-card__sci">${escapeHtml(card.scientificName)}</div>`
                  : ''
              }
              ${
                metaLine
                  ? `<div class="ai-species-card__meta">${escapeHtml(metaLine)}</div>`
                  : ''
              }
            </div>
            <span class="ai-species-card__arrow" aria-hidden="true">→</span>
          </a>
        `;
      })
      .join('');

    const strip = document.createElement('div');
    strip.className = 'ai-species-strip';
    strip.innerHTML = cardsHtml;
    strip.querySelectorAll('img').forEach((img) => {
      img.addEventListener('error', () => {
        img.style.display = 'none';
      });
    });
    extras.appendChild(strip);
  }

  if (actions.length > 0) {
    const filteredActions = identification?.detailUrl
      ? actions.filter((act) => act.href !== identification.detailUrl)
      : actions;
    if (filteredActions.length > 0) {
      const actionsRow = document.createElement('div');
      actionsRow.className = 'ai-msg__actions';
      actionsRow.innerHTML = filteredActions
        .map((act) => {
          const safeHref = sanitizeUrl(act.href);
          if (!safeHref) return '';
          return `<a href="${escapeHtml(safeHref)}" class="ai-action-link">${escapeHtml(act.label)} <span aria-hidden="true">→</span></a>`;
        })
        .join('');
      extras.appendChild(actionsRow);
    }
  }

  if (followUps.length > 0 && typeof onFollowUpSelect === 'function') {
    const followWrap = document.createElement('div');
    followWrap.className = 'ai-msg__followups';
    followWrap.innerHTML = `
      <p class="ai-msg__followups-label">Continue exploring</p>
      <div class="ai-msg__followups-list">
        ${followUps
          .map(
            (q) =>
              `<button type="button" class="ai-suggestion-btn" data-followup-prompt="${escapeHtml(q)}">${escapeHtml(q)}</button>`
          )
          .join('')}
      </div>
    `;
    followWrap.querySelectorAll('[data-followup-prompt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prompt = btn.getAttribute('data-followup-prompt');
        followWrap.remove();
        onFollowUpSelect(prompt);
      });
    });
    extras.appendChild(followWrap);
  }

  const metaEl = assistantBubble.querySelector('.ai-msg__meta');
  if (metaEl) {
    assistantBubble.insertBefore(extras, metaEl);
  } else {
    assistantBubble.appendChild(extras);
  }
}

export function clearActiveFollowUps(container) {
  if (!container) return;
  container.querySelectorAll('.ai-msg__followups').forEach((el) => el.remove());
}
