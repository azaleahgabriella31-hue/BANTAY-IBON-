import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { getSession, onAuthStateChange, updatePassword } from '../../shared/js/auth/auth-service.js';

async function initResetPassword() {
  await initPublicPage({ pageKey: 'reset-password' });

  const statusEl = document.getElementById('recovery-status');
  const form = document.getElementById('reset-form');
  const passInput = document.getElementById('reset-password');
  const confirmInput = document.getElementById('reset-confirm');
  const feedbackEl = document.getElementById('reset-feedback');
  const submitBtn = document.getElementById('reset-submit-btn');

  let hasRecoverySession = false;

  const checkSession = async () => {
    const session = await getSession().catch(() => null);
    hasRecoverySession = Boolean(session);
    if (!hasRecoverySession) {
      statusEl.innerHTML = `
        <p class="form-hint">
          Open this page using the recovery link sent to your email so Supabase can verify your reset token.
        </p>
      `;
    } else {
      statusEl.innerHTML = '<p class="form-success">Recovery session verified. You may now set your new password.</p>';
    }
  };

  onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' || (session && !hasRecoverySession)) {
      hasRecoverySession = true;
      statusEl.innerHTML = '<p class="form-success">Recovery session verified. You may now set your new password.</p>';
    }
  });

  await checkSession();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedbackEl.innerHTML = '';

    const p1 = passInput.value;
    const p2 = confirmInput.value;
    if (p1.length < 6) {
      feedbackEl.innerHTML = '<p class="form-error">Password must be at least 6 characters long.</p>';
      return;
    }
    if (p1 !== p2) {
      feedbackEl.innerHTML = '<p class="form-error">Passwords do not match.</p>';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Updating...';

    try {
      await updatePassword(p1);
      feedbackEl.innerHTML = '<p class="form-success">Your password has been updated. Redirecting to sign in...</p>';
      window.setTimeout(() => {
        window.location.replace('/src/pages/login/login.html');
      }, 1500);
    } catch (err) {
      feedbackEl.innerHTML = `<p class="form-error">${escapeHtml(err.message || 'Unable to update password. Please request a fresh recovery link.')}</p>`;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Update Password';
    }
  });
}

initResetPassword();
