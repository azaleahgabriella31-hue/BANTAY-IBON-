import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { loginUser, logoutUser } from '../../shared/js/auth/auth-service.js';
import { verifyAdminAccess } from '../../shared/js/auth/admin-auth.js';
import { redirectIfAuthenticated, resolveSafeNextUrl } from '../../shared/js/auth/auth-guard.js';

async function initLogin() {
  await redirectIfAuthenticated('/src/pages/home/home.html');
  await initPublicPage({ pageKey: 'login' });

  const form = document.getElementById('login-form');
  const emailInput = document.getElementById('login-email');
  const passwordInput = document.getElementById('login-password');
  const feedbackEl = document.getElementById('login-feedback');
  const submitBtn = document.getElementById('login-submit-btn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedbackEl.innerHTML = '';

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      feedbackEl.innerHTML = '<p class="form-error">Please enter both your email address and password.</p>';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
      const { profile } = await loginUser({ email, password });
      const params = new URLSearchParams(window.location.search);
      const safeNext = resolveSafeNextUrl(params.get('next'));

      const check = await verifyAdminAccess();
      if (check.status === 'authorized') {
        window.location.replace(safeNext || '/src/admin/dashboard/dashboard.html');
        return;
      }

      if (String(profile?.role || '').toLowerCase() === 'admin') {
        await logoutUser().catch(() => {});
        feedbackEl.innerHTML = `<p class="form-error">${escapeHtml(check.message || 'Unable to verify administrator privileges.')}</p>`;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In';
        return;
      }

      if (safeNext && !safeNext.startsWith('/src/admin/')) {
        window.location.replace(safeNext);
      } else {
        window.location.replace('/src/pages/home/home.html');
      }
    } catch (err) {
      feedbackEl.innerHTML = `<p class="form-error">${escapeHtml(err.message || 'Invalid email or password.')}</p>`;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In';
    }
  });
}

initLogin();
