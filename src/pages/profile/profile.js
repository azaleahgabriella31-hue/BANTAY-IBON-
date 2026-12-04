import { initPublicPage } from '../../shared/js/app-init.js';
import {
  buildProfileViewModel,
  escapeHtml,
  filterQuizAttemptsByDifficulty,
  formatJournalStatusLabel,
  formatQuizAttemptDate,
  normalizeConservationStatus,
  validateUploadFile,
} from '../../shared/js/utils/pure-logic.js';
import { fetchUserQuizAttempts } from '../../shared/js/services/results-service.js';
import { fetchUserFavorites } from '../../shared/js/services/favorites-service.js';
import { fetchJournalEntries } from '../../shared/js/services/bird-journal-service.js';
import { resolveAvatarUrl, updateUserProfile, uploadUserAvatar } from '../../shared/js/services/profile-service.js';
import { showToast } from '../../shared/js/components/toast.js';

function renderAvatarContent(avatarUrl, fullName, initials) {
  if (avatarUrl) {
    return `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(fullName)}" referrerpolicy="no-referrer" />`;
  }
  return escapeHtml(initials);
}

function renderFavoriteItemCard(fav) {
  const sp = fav?.species;
  if (!sp) return '';
  const status = normalizeConservationStatus(sp.conservation_status);

  let badgeClass = 'badge-nt';
  if (status.tone === 'critical' || status.tone === 'endangered') {
    badgeClass = 'badge-ce';
  } else if (status.tone === 'vulnerable') {
    badgeClass = 'badge-vu';
  }

  return `
    <a href="/src/pages/species-detail/species-detail.html?id=${encodeURIComponent(sp.id)}" class="item-card">
      <div>
        <h3 class="item-title">${escapeHtml(sp.common_name)}</h3>
        ${sp.scientific_name ? `<p class="item-sub">${escapeHtml(sp.scientific_name)}</p>` : ''}
      </div>
      <span class="badge ${badgeClass}">${escapeHtml(status.label)}</span>
    </a>
  `;
}

function renderJournalItemCard(entry) {
  const title = entry.common_name || entry.species_name || 'Observation Sighting';
  const sci = entry.scientific_name ? ` <span class="item-sub">(${escapeHtml(entry.scientific_name)})</span>` : '';
  const rawDate = entry.observation_date || entry.created_at;
  const dateFormatted = rawDate ? formatQuizAttemptDate(rawDate) : '';
  const loc = entry.location ? escapeHtml(entry.location) : '';
  const statusLabel = formatJournalStatusLabel(entry.identification_status);
  const metaParts = [dateFormatted, loc].filter(Boolean).join(' • ');
  const notes = String(entry.notes || '').trim();
  const noteSnippet = notes ? `"${escapeHtml(notes.length > 95 ? notes.slice(0, 92) + '...' : notes)}"` : '';

  return `
    <a href="/src/pages/bird-journal/bird-journal.html" class="item-card item-card-journal">
      <div class="journal-card-top">
        <div>
          <h3 class="item-title">${escapeHtml(title)}${sci}</h3>
          ${metaParts ? `<p class="item-meta tabular-nums">${metaParts}</p>` : ''}
        </div>
        <span class="badge badge-un">${escapeHtml(statusLabel)}</span>
      </div>
      ${noteSnippet ? `<p class="journal-quote-snippet">${noteSnippet}</p>` : ''}
    </a>
  `;
}

function renderQuizTableHtml(attemptsList) {
  if (!attemptsList || attemptsList.length === 0) {
    return `<div class="profile-empty-substate">No quiz activity found for this filter.</div>`;
  }

  return `
    <div class="activity-table-wrap">
      <table class="activity-table">
        <thead>
          <tr>
            <th>Difficulty</th>
            <th>Score</th>
            <th>Completed</th>
            <th style="text-align: right">Review</th>
          </tr>
        </thead>
        <tbody>
          ${attemptsList
            .map((a) => {
              const rawDiff = String(a.difficulty || 'Easy').toLowerCase();
              const diffLabel = rawDiff.charAt(0).toUpperCase() + rawDiff.slice(1);
              const score = a.computedPercentage ?? a.score ?? 0;
              const dotClass = score > 0 ? 'score-dot--positive' : 'score-dot--neutral';
              const dateStr = formatQuizAttemptDate(a.created_at || a.completed_at);
              return `
                <tr>
                  <td>${escapeHtml(diffLabel)}</td>
                  <td class="tabular-nums"><span class="score-dot ${dotClass}">•</span> ${score}%</td>
                  <td class="tabular-nums">${escapeHtml(dateStr)}</td>
                  <td style="text-align: right">
                    <a href="/src/pages/quiz-results/quiz-results.html?attempt=${encodeURIComponent(a.id)}" class="btn-ghost">View</a>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function initProfilePage() {
  const { authContext } = await initPublicPage({ pageKey: 'profile' });
  const root = document.getElementById('profile-root');
  if (!root) return;

  if (!authContext?.user) {
    root.innerHTML = `
      <div class="empty-state card">
        <h2 class="empty-state__title font-serif">Sign In to View Your Profile</h2>
        <p class="empty-state__desc">Sign in to manage your profile, track quiz mastery, and access your favorite species and Bird Journal entries.</p>
        <a href="/src/pages/login/login.html?next=${encodeURIComponent('/src/pages/profile/profile.html')}" class="btn-cream" style="margin-top:14px;">Sign In</a>
      </div>
    `;
    return;
  }

  const { user, profile } = authContext;
  const [attemptsRes, favoritesRes, journalRes, avatarUrl] = await Promise.all([
    fetchUserQuizAttempts(user.id),
    fetchUserFavorites(user.id),
    fetchJournalEntries(user.id),
    resolveAvatarUrl(profile?.avatar_url),
  ]);

  const attempts = attemptsRes.data || [];
  const favorites = (favoritesRes.data || []).filter((f) => f?.species);
  const journalEntries = journalRes.data || [];

  const vm = buildProfileViewModel({
    user,
    profile,
    attempts,
    favorites,
    journalEntries,
  });

  const { fullName, email, initials, joinedDate, favoritesCount, journalCount, stats } = vm;

  const previewFavorites = favorites.slice(0, 4);
  const moreFavs = Math.max(0, favoritesCount - previewFavorites.length);

  root.innerHTML = `
    <!-- SECTION 1: PROFILE HEADER & DETAILS -->
    <section class="profile-card" aria-label="Profile Header and Details">
      <div class="profile-grid">
        <div class="profile-identity">
          <div class="avatar-row">
            <div class="profile-avatar" id="profile-avatar-box" aria-hidden="true">
              ${renderAvatarContent(avatarUrl, fullName, initials)}
            </div>
            <div class="profile-identity-meta">
              <h1 class="user-handle font-serif" id="profile-display-name">${escapeHtml(fullName)}</h1>
              <p class="user-email">${escapeHtml(email)}</p>
              <p class="user-meta tabular-nums">Member since ${escapeHtml(joinedDate)} &bull; ${journalCount} journal ${journalCount === 1 ? 'entry' : 'entries'}</p>
            </div>
          </div>

          <div class="stat-mini-grid">
            <div class="stat-mini-box">
              <div class="stat-mini-val tabular-nums">${favoritesCount}</div>
              <div class="stat-mini-label">Favorites</div>
            </div>
            <div class="stat-mini-box">
              <div class="stat-mini-val tabular-nums">${journalCount}</div>
              <div class="stat-mini-label">Journal</div>
            </div>
            <div class="stat-mini-box">
              <div class="stat-mini-val tabular-nums">${stats.totalAttempts}</div>
              <div class="stat-mini-label">Quizzes</div>
            </div>
          </div>
        </div>

        <div class="profile-form-area">
          <div>
            <h2 class="section-title font-serif">Profile Details</h2>
            <p class="section-subtitle">
              Update how your name and photo appear across your Bantay Ibon account.
            </p>

            <form id="profile-update-form" class="profile-edit-form" novalidate>
              <div class="form-fields">
                <div class="field-group">
                  <label for="profile-fullname">Full Name</label>
                  <input id="profile-fullname" class="text-input" type="text" value="${escapeHtml(fullName)}" required />
                </div>

                <div class="field-group">
                  <label for="profile-avatar-input">Profile Image</label>
                  <div class="file-input-wrap">
                    <button type="button" class="file-btn" id="filePickerBtn">
                      Choose file
                    </button>
                    <span id="fileNameLabel" class="file-label-text">No file chosen</span>
                    <input
                      id="profile-avatar-input"
                      type="file"
                      class="sr-only"
                      accept=".jpg,.jpeg,.png,.webp"
                      style="display:none;"
                    />
                  </div>
                  <p class="helper-hint">JPG, PNG, or WEBP up to 2 MB.</p>
                </div>
              </div>

              <div id="profile-form-error" class="form-error" style="display:none; margin-top:12px; color:var(--danger-ink, #8b261d); font-size:0.8rem;"></div>

              <div style="margin-top:20px;">
                <button type="submit" id="profile-save-btn" class="btn-cream">Save Profile Changes</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 2: FIELD STUDY & OBSERVATION COLLECTIONS -->
    <section class="profile-card" aria-label="Field Study and Observation Collections">
      <div class="collections-header">
        <div>
          <h2 class="section-title font-serif" id="collectionsSectionHeading">Field Study &amp; Observation Collections</h2>
          <p class="section-subtitle" id="collectionsSectionSubheading">
            Switch between side-by-side overview or expanded single-collection focus
          </p>
        </div>

        <div class="tab-bar" role="tablist" aria-label="Collections View Mode">
          <button
            type="button"
            class="tab-btn active"
            role="tab"
            aria-selected="true"
            data-tab="side-by-side"
          >
            Side-by-Side
          </button>

          <button
            type="button"
            class="tab-btn"
            role="tab"
            aria-selected="false"
            data-tab="favorites"
          >
            Favorite Species <span class="tab-count tabular-nums">${favoritesCount}</span>
          </button>

          <button
            type="button"
            class="tab-btn"
            role="tab"
            aria-selected="false"
            data-tab="journal"
          >
            Bird Journal <span class="tab-count tabular-nums">${journalCount}</span>
          </button>
        </div>
      </div>

      <div class="collections-content" id="collectionsContentArea">
        <!-- Rendered dynamically by view mode switcher -->
      </div>
    </section>

    <!-- SECTION 3: QUIZ MASTERY & ACTIVITY -->
    <section class="profile-card" aria-label="Quiz Mastery and Activity">
      <div class="quiz-header">
        <div>
          <h2 class="section-title font-serif">Quiz Mastery &amp; Activity</h2>
          <p class="section-subtitle">
            Track your performance by difficulty and revisit detailed answer reviews
          </p>
        </div>
        <a href="/src/pages/quizzes/quizzes.html" class="btn-emerald">Take a Quiz</a>
      </div>

      <div class="kpi-grid">
        <div class="kpi-box">
          <div class="kpi-label">Quizzes Attempted</div>
          <div class="kpi-value tabular-nums">${stats.totalAttempts}</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Average Score</div>
          <div class="kpi-value tabular-nums">${stats.averageScore}%</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">Highest Score</div>
          <div class="kpi-value tabular-nums">${stats.highestScore}%</div>
        </div>
      </div>

      <div class="difficulty-grid">
        <div class="diff-box">
          <div class="diff-top">
            <span class="diff-name">Easy Level</span>
            <span class="diff-pct tabular-nums">${stats.byDifficulty.easy.average}%</span>
          </div>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-fill" style="width: ${Math.max(0, Math.min(100, stats.byDifficulty.easy.average))}%;"></div>
          </div>
          <div class="diff-attempts tabular-nums">${stats.byDifficulty.easy.attempts} ${stats.byDifficulty.easy.attempts === 1 ? 'attempt' : 'attempts'}</div>
        </div>

        <div class="diff-box">
          <div class="diff-top">
            <span class="diff-name">Medium Level</span>
            <span class="diff-pct tabular-nums">${stats.byDifficulty.medium.average}%</span>
          </div>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-fill" style="width: ${Math.max(0, Math.min(100, stats.byDifficulty.medium.average))}%;"></div>
          </div>
          <div class="diff-attempts tabular-nums">${stats.byDifficulty.medium.attempts} ${stats.byDifficulty.medium.attempts === 1 ? 'attempt' : 'attempts'}</div>
        </div>

        <div class="diff-box">
          <div class="diff-top">
            <span class="diff-name">Hard Level</span>
            <span class="diff-pct tabular-nums">${stats.byDifficulty.hard.average}%</span>
          </div>
          <div class="progress-track" aria-hidden="true">
            <div class="progress-fill" style="width: ${Math.max(0, Math.min(100, stats.byDifficulty.hard.average))}%;"></div>
          </div>
          <div class="diff-attempts tabular-nums">${stats.byDifficulty.hard.attempts} ${stats.byDifficulty.hard.attempts === 1 ? 'attempt' : 'attempts'}</div>
        </div>
      </div>

      <div class="recent-activity-header">
        <h3 class="section-title font-serif" style="font-size:1.15rem; margin:0;">Recent Quiz Activity</h3>
        <div class="quiz-filter-bar" role="group" aria-label="Filter activity by difficulty">
          <button type="button" class="quiz-filter-btn active" data-filter="all">All</button>
          <button type="button" class="quiz-filter-btn" data-filter="easy">Easy</button>
          <button type="button" class="quiz-filter-btn" data-filter="medium">Medium</button>
          <button type="button" class="quiz-filter-btn" data-filter="hard">Hard</button>
        </div>
      </div>

      <div id="quizActivityTableContainer">
        ${renderQuizTableHtml(stats.recentAttempts)}
      </div>
    </section>
  `;

  // Dynamic Collections View Switcher
  const collectionsArea = document.getElementById('collectionsContentArea');
  let currentCollectionView = 'side-by-side';

  function renderCollectionsView(mode) {
    if (!collectionsArea) return;

    if (mode === 'side-by-side') {
      collectionsArea.innerHTML = `
        <div class="collections-side-by-side">
          <!-- Column 1: Favorite Species -->
          <div class="collection-column">
            <div>
              <div class="collection-col-header">
                <h3 class="col-heading-title font-serif">Favorite Species (${favoritesCount})</h3>
                ${moreFavs > 0 ? `<span class="col-more-badge tabular-nums">+${moreFavs} more</span>` : ''}
              </div>
              <p class="section-subtitle">Bookmarked Philippine bird species for quick study</p>

              <div class="species-card-list" style="margin-top:14px;">
                ${
                  favoritesCount === 0
                    ? `<div class="profile-empty-substate">No favorite species saved yet. Bookmark birds from the species directory!</div>`
                    : previewFavorites.map(renderFavoriteItemCard).join('')
                }
              </div>
            </div>

            <div style="margin-top:14px;">
              <a href="/src/pages/favorites/favorites.html" id="profile-view-favorites-btn" class="btn-cream btn-full">
                Manage All Favorite Birds
              </a>
            </div>
          </div>

          <!-- Column 2: Bird Journal Entries -->
          <div class="collection-column">
            <div>
              <div class="collection-col-header">
                <h3 class="col-heading-title font-serif">Bird Journal Entries (${journalCount})</h3>
              </div>
              <p class="section-subtitle">Recorded bird sightings, notes, and identifications</p>

              <div class="journal-card-list" style="margin-top:14px;">
                ${
                  journalEntries.length === 0
                    ? `<div class="profile-empty-substate">No observation entries recorded yet.</div>`
                    : journalEntries.slice(0, 4).map(renderJournalItemCard).join('')
                }
              </div>
            </div>

            <div style="margin-top:14px;">
              <a href="/src/pages/bird-journal/bird-journal.html" id="profile-view-entries-btn" class="btn-cream btn-full">
                Manage Journal Entries
              </a>
            </div>
          </div>
        </div>
      `;
    } else if (mode === 'favorites') {
      collectionsArea.innerHTML = `
        <div class="collection-expanded-view">
          <div class="collection-col-header" style="margin-bottom:4px;">
            <h3 class="col-heading-title font-serif">Favorite Species (${favoritesCount})</h3>
          </div>
          <p class="section-subtitle" style="margin-bottom:16px;">
            Complete list of bookmarked Philippine bird species for field study
          </p>

          <div class="collection-expanded-grid">
            ${
              favoritesCount === 0
                ? `<div class="profile-empty-substate" style="grid-column: span 2;">No favorite species saved yet.</div>`
                : favorites.map(renderFavoriteItemCard).join('')
            }
          </div>

          <div style="margin-top:20px; text-align:right;">
            <a href="/src/pages/favorites/favorites.html" class="btn-cream">
              Manage All Favorite Birds &rarr;
            </a>
          </div>
        </div>
      `;
    } else if (mode === 'journal') {
      collectionsArea.innerHTML = `
        <div class="collection-expanded-view">
          <div class="collection-col-header" style="margin-bottom:4px;">
            <h3 class="col-heading-title font-serif">Bird Journal Entries (${journalCount})</h3>
          </div>
          <p class="section-subtitle" style="margin-bottom:16px;">
            All logged observations, field notes, and community ID verifications
          </p>

          <div class="journal-card-list" style="margin-bottom:16px;">
            ${
              journalEntries.length === 0
                ? `<div class="profile-empty-substate">No journal entries recorded yet.</div>`
                : journalEntries.map(renderJournalItemCard).join('')
            }
          </div>

          <div style="margin-top:20px; text-align:right;">
            <a href="/src/pages/bird-journal/bird-journal.html" class="btn-cream">
              Manage Journal Entries &rarr;
            </a>
          </div>
        </div>
      `;
    }
  }

  // Initial render of collections
  renderCollectionsView(currentCollectionView);

  // Tab buttons interaction
  const tabButtons = root.querySelectorAll('.collections-header .tab-btn');
  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.tab;
      if (!mode || mode === currentCollectionView) return;
      currentCollectionView = mode;

      tabButtons.forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');

      renderCollectionsView(currentCollectionView);
    });
  });

  // Quiz Filter Pills Interaction
  const filterBtns = root.querySelectorAll('.quiz-filter-btn');
  const quizTableContainer = document.getElementById('quizActivityTableContainer');
  let activeFilter = 'all';

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.filter || 'all';
      if (filter === activeFilter) return;
      activeFilter = filter;

      filterBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      const filtered = filterQuizAttemptsByDifficulty(stats.recentAttempts, activeFilter);
      if (quizTableContainer) {
        quizTableContainer.innerHTML = renderQuizTableHtml(filtered);
      }
    });
  });

  // Profile update form handling
  const form = document.getElementById('profile-update-form');
  const saveBtn = document.getElementById('profile-save-btn');
  const errEl = document.getElementById('profile-form-error');
  const avatarInput = document.getElementById('profile-avatar-input');
  const avatarBox = document.getElementById('profile-avatar-box');
  const fileNameLabel = document.getElementById('fileNameLabel');
  const filePickerBtn = document.getElementById('filePickerBtn');

  let currentAvatarUrl = avatarUrl;
  let previewObjectUrl = null;

  filePickerBtn?.addEventListener('click', () => {
    avatarInput?.click();
  });

  avatarInput?.addEventListener('change', () => {
    if (errEl) errEl.style.display = 'none';
    const file = avatarInput.files?.[0];
    if (!file) {
      if (fileNameLabel) fileNameLabel.textContent = 'No file chosen';
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
      }
      if (avatarBox) {
        avatarBox.innerHTML = renderAvatarContent(currentAvatarUrl, document.getElementById('profile-fullname')?.value || fullName, initials);
      }
      return;
    }

    if (fileNameLabel) fileNameLabel.textContent = file.name;

    const validation = validateUploadFile(file, { allowDocuments: false, maxBytes: 2 * 1024 * 1024 });
    if (!validation.valid) {
      if (errEl) {
        errEl.textContent = validation.error;
        errEl.style.display = 'block';
      } else {
        showToast(validation.error, 'error');
      }
      avatarInput.value = '';
      if (fileNameLabel) fileNameLabel.textContent = 'No file chosen';
      return;
    }

    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
    }
    previewObjectUrl = URL.createObjectURL(file);
    if (avatarBox) {
      avatarBox.innerHTML = `<img src="${escapeHtml(previewObjectUrl)}" alt="Selected profile preview" />`;
    }
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (errEl) errEl.style.display = 'none';

    const newName = document.getElementById('profile-fullname')?.value.trim();
    const avatarFile = avatarInput?.files?.[0];

    if (!newName) {
      if (errEl) {
        errEl.textContent = 'Full name is required.';
        errEl.style.display = 'block';
      } else {
        showToast('Full name is required.', 'error');
      }
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
    try {
      let avatarPath;
      if (avatarFile) {
        const uploaded = await uploadUserAvatar(user.id, avatarFile);
        avatarPath = uploaded.objectPath;
        if (uploaded.signedUrl && avatarBox) {
          currentAvatarUrl = uploaded.signedUrl;
          avatarBox.innerHTML = renderAvatarContent(uploaded.signedUrl, newName, initials);
        }
      }
      await updateUserProfile(user.id, { fullName: newName, avatarPath });
      const displayNameEl = document.getElementById('profile-display-name');
      if (displayNameEl) {
        displayNameEl.textContent = newName;
      }
      if (avatarInput) {
        avatarInput.value = '';
      }
      if (fileNameLabel) fileNameLabel.textContent = 'No file chosen';
      showToast('Profile updated successfully.', 'success');
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Unable to update profile.';
        errEl.style.display = 'block';
      } else {
        showToast(err.message || 'Unable to update profile.', 'error');
      }
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Profile Changes';
    }
  });
}

initProfilePage();
