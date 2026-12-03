import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { requestPasswordReset } from '../../shared/js/auth/auth-service.js';

async function initForgotPassword() {
  await initPublicPage({ pageKey: 'forgot-password' });

  const form = document.getElementById('forgot-form');
  const emailInput = document.getElementById('forgot-email');
  const feedbackEl = document.getElementById('forgot-feedback');
  const submitBtn = document.getElementById('forgot-submit-btn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedbackEl.innerHTML = '';
    const email = emailInput.value.trim();

    if (!email) {
      feedbackEl.innerHTML = '<p class="form-error">Please enter your email address.</p>';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending link...';

    try {
      await requestPasswordReset(email);
      feedbackEl.innerHTML = `
        <p class="form-success">
          If an account exists for ${escapeHtml(email)}, a password reset link has been sent. Please check your inbox.
        </p>
      `;
      form.reset();
    } catch (err) {
      feedbackEl.innerHTML = `<p class="form-error">${escapeHtml(err.message || 'Unable to send recovery email.')}</p>`;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send Recovery Link';
    }
  });
}

initForgotPassword();
