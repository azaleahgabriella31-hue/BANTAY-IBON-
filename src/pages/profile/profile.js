import { initPublicPage } from '../../shared/js/app-init.js';
import { computeLearningStats, escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { fetchUserQuizAttempts } from '../../shared/js/services/results-service.js';
import { fetchUserFavorites } from '../../shared/js/services/favorites-service.js';
import { fetchJournalEntries } from '../../shared/js/services/bird-journal-service.js';
import { resolveAvatarUrl, updateUserProfile, uploadUserAvatar } from '../../shared/js/services/profile-service.js';
import { showToast } from '../../shared/js/components/toast.js';

async function initProfilePage() {
  const { authContext } = await initPublicPage({ pageKey: 'profile' });
  const root = document.getElementById('profile-root');

  if (!authContext?.user) {
    root.innerHTML = `
      <div class="empty-state">
        <h2 class="empty-state__title">Sign In to View Your Profile</h2>
        <p class="empty-state__desc">Sign in to manage your profile, track quiz mastery, and access your favorite species.</p>
        <a href="/src/pages/login/login.html?next=${encodeURIComponent('/src/pages/profile/profile.html')}" class="btn btn-primary" style="margin-top:8px;">Sign In</a>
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
  const favorites = favoritesRes.data || [];
  const journalEntries = journalRes.data || [];
  const stats = computeLearningStats(attempts);

  const fullName = profile?.full_name || user.user_metadata?.full_name || 'Bantay Ibon Learner';
  const initials = fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'BI';

  const joinedDate = user.created_at ? new Date(user.created_at).toLocaleDateString() : 'Unavailable';

  root.innerHTML = `
    <div class="atlas-split-2">
      <div style="display:flex; flex-direction:column; gap:24px;">
        <section class="atlas-panel">
          <div class="profile-header-card">
            <div class="profile-avatar" id="profile-avatar-box">
              ${avatarUrl ? `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(fullName)}" referrerpolicy="no-referrer" />` : escapeHtml(initials)}
            </div>
            <div>
              <h2 id="profile-display-name">${escapeHtml(fullName)}</h2>
              <p style="color:var(--muted);">${escapeHtml(user.email || '')}</p>
              <div class="meta-line" style="margin-top:6px;">
                <span>Member since ${escapeHtml(joinedDate)}</span>
                <span class="meta-sep">&middot;</span>
                <span class="tabular-nums">${journalEntries.length} journal ${journalEntries.length === 1 ? 'entry' : 'entries'}</span>
              </div>
            </div>
          </div>

          <form id="profile-update-form" class="profile-edit-form">
            <div class="form-group">
              <label for="profile-fullname" class="form-label">Full Name</label>
              <input type="text" id="profile-fullname" class="form-control" value="${escapeHtml(fullName)}" required />
            </div>

            <div class="form-group">
              <label for="profile-avatar-input" class="form-label">Profile Image (JPG, PNG, WEBP up to 2 MB)</label>
              <input type="file" id="profile-avatar-input" class="form-control" accept=".jpg,.jpeg,.png,.webp" />
            </div>

            <div>
              <button type="submit" id="profile-save-btn" class="btn btn-primary">Save Changes</button>
            </div>
          </form>
        </section>

        <section class="atlas-panel" id="learning">
          <h2 style="margin-top:0;">Quiz Mastery &amp; Activity</h2>

          <div class="kpi-strip" style="margin-top:18px; display:grid; grid-template-columns:repeat(3, 1fr); gap:16px;">
            <div class="kpi-card">
              <div class="kpi-card__label">Quizzes Attempted</div>
              <div class="kpi-card__value">${stats.totalAttempts}</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-card__label">Average Score</div>
              <div class="kpi-card__value">${stats.averageScore}%</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-card__label">Highest Score</div>
              <div class="kpi-card__value">${stats.highestScore}%</div>
            </div>
          </div>

          <div style="margin-top:20px;">
            <div class="kpi-card">
              <div class="kpi-card__label">Performance by Difficulty</div>
              <div style="margin-top:10px; display:flex; flex-direction:column; gap:6px; font-size:0.9rem;">
                <div class="tabular-nums">Easy: <strong>${stats.byDifficulty.easy.average}%</strong> (${stats.byDifficulty.easy.attempts} attempts)</div>
                <div class="tabular-nums">Medium: <strong>${stats.byDifficulty.medium.average}%</strong> (${stats.byDifficulty.medium.attempts} attempts)</div>
                <div class="tabular-nums">Hard: <strong>${stats.byDifficulty.hard.average}%</strong> (${stats.byDifficulty.hard.attempts} attempts)</div>
              </div>
            </div>
          </div>

          <div style="margin-top:24px;">
            <h3 style="margin-bottom:12px;">Recent Quiz Activity</h3>
            ${
              stats.recentAttempts.length === 0
                ? `<div class="empty-state">
                    <p class="empty-state__desc">You have not completed any quizzes yet.</p>
                    <a href="/src/pages/quizzes/quizzes.html" class="btn btn-sm btn-primary">Take Your First Quiz</a>
                  </div>`
                : `<div class="table-wrap">
                    <table class="atlas-table">
                      <thead>
                        <tr>
                          <th>Difficulty</th>
                          <th>Score</th>
                          <th>Completed</th>
                          <th>Review</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${stats.recentAttempts
                          .map(
                            (a) => `
                          <tr>
                            <td style="text-transform:capitalize;">${escapeHtml(a.difficulty || 'Easy')}</td>
                            <td class="tabular-nums">${a.computedPercentage}%</td>
                            <td class="tabular-nums">${escapeHtml(new Date(a.created_at || a.completed_at).toLocaleDateString())}</td>
                            <td><a href="/src/pages/quiz-results/quiz-results.html?attempt=${encodeURIComponent(a.id)}" class="btn btn-sm btn-ghost">View</a></td>
                          </tr>
                        `
                          )
                          .join('')}
                      </tbody>
                    </table>
                  </div>`
            }
          </div>
        </section>
      </div>

      <aside style="display:flex; flex-direction:column; gap:24px;">
        <section class="atlas-panel">
          <h2 style="margin-top:0;">Favorite Species (${favorites.length})</h2>
          <div style="margin-top:14px; max-height:360px; overflow-y:auto; padding-right:4px; display:flex; flex-direction:column; gap:10px;">
            ${
              favorites.length === 0
                ? '<p class="form-hint">No favorite species saved yet.</p>'
                : favorites
                    .map((fav) => {
                      const sp = fav.species;
                      if (!sp) return '';
                      return `
                        <a href="/src/pages/species-detail/species-detail.html?id=${encodeURIComponent(sp.id)}" class="home-resource-item" style="text-decoration:none; display:block; padding:10px 12px; border:1px solid var(--line); border-radius:var(--radius-sm);">
                          <div style="font-weight:600;">${escapeHtml(sp.common_name)}</div>
                          <div class="scientific-name" style="font-size:0.84rem;">${escapeHtml(sp.scientific_name || '')}</div>
                        </a>
                      `;
                    })
                    .join('')
            }
          </div>
          <div style="margin-top:14px;">
            <a href="/src/pages/favorites/favorites.html" class="btn btn-secondary btn-sm" style="width:100%; text-align:center;">Manage All Favorites</a>
          </div>
        </section>

        <section class="atlas-panel">
          <h2 style="margin-top:0;">Personal Observation Fieldbook</h2>
          <div style="margin-top:14px; max-height:360px; overflow-y:auto; padding-right:4px; display:flex; flex-direction:column; gap:10px;">
            ${
              journalEntries.length === 0
                ? '<p class="form-hint">No personal observation notes recorded yet.</p>'
                : journalEntries
                    .map((entry) => {
                      const title = entry.common_name || 'Observation Entry';
                      const sci = entry.scientific_name ? `<span class="scientific-name" style="font-size:0.82rem; color:var(--muted); margin-left:6px;">(${escapeHtml(entry.scientific_name)})</span>` : '';
                      const dateStr = entry.observation_date || entry.created_at ? new Date(entry.observation_date || entry.created_at).toLocaleDateString() : '';
                      const loc = entry.location ? `&bull; ${escapeHtml(entry.location)}` : '';
                      const status = entry.identification_status ? `<span style="font-size:0.75rem; padding:2px 6px; border-radius:4px; background:var(--sage-tint); color:var(--sage); text-transform:capitalize;">${escapeHtml(entry.identification_status)}</span>` : '';
                      return `
                        <a href="/src/pages/bird-journal/bird-journal.html" style="text-decoration:none; display:block; padding:12px; border:1px solid var(--line); border-radius:var(--radius-sm); background:var(--surface-elevated);">
                          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                            <div style="font-weight:600; color:var(--text-primary);">${escapeHtml(title)} ${sci}</div>
                            ${status}
                          </div>
                          <div class="tabular-nums" style="font-size:0.84rem; color:var(--muted); margin-top:4px; display:flex; gap:6px; align-items:center;">
                            <span>${escapeHtml(dateStr)}</span>
                            ${loc ? `<span>${loc}</span>` : ''}
                          </div>
                        </a>
                      `;
                    })
                    .join('')
            }
          </div>
          <div style="margin-top:14px;">
            <a href="/src/pages/bird-journal/bird-journal.html" class="btn btn-secondary btn-sm" style="width:100%; text-align:center;">Open Bird Journal</a>
          </div>
        </section>
      </aside>
    </div>
  `;

  const form = document.getElementById('profile-update-form');
  const saveBtn = document.getElementById('profile-save-btn');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newName = document.getElementById('profile-fullname').value.trim();
    const avatarFile = document.getElementById('profile-avatar-input').files?.[0];
    if (!newName) {
      showToast('Full name is required.', 'error');
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
    try {
      let avatarPath;
      if (avatarFile) {
        const uploaded = await uploadUserAvatar(user.id, avatarFile);
        avatarPath = uploaded.objectPath;
        const avatarBox = document.getElementById('profile-avatar-box');
        if (uploaded.signedUrl && avatarBox) {
          avatarBox.innerHTML = `<img src="${escapeHtml(uploaded.signedUrl)}" alt="${escapeHtml(newName)}" referrerpolicy="no-referrer" />`;
        }
      }
      await updateUserProfile(user.id, { fullName: newName, avatarPath });
      document.getElementById('profile-display-name').textContent = newName;
      showToast('Profile updated successfully.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to update profile.', 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Changes';
    }
  });
}

initProfilePage();
