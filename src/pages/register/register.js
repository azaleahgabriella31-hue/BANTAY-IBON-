import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { registerUser } from '../../shared/js/auth/auth-service.js';
import { redirectIfAuthenticated } from '../../shared/js/auth/auth-guard.js';

async function initRegister() {
  await redirectIfAuthenticated('/src/pages/home/home.html');
  await initPublicPage({ pageKey: 'register' });

  const form = document.getElementById('register-form');
  const nameInput = document.getElementById('reg-name');
  const emailInput = document.getElementById('reg-email');
  const passInput = document.getElementById('reg-password');
  const confirmInput = document.getElementById('reg-confirm');
  const feedbackEl = document.getElementById('register-feedback');
  const submitBtn = document.getElementById('register-submit-btn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedbackEl.innerHTML = '';

    const fullName = nameInput.value.trim();
    const email = emailInput.value.trim();
    const password = passInput.value;
    const confirm = confirmInput.value;

    if (!fullName || !email || !password) {
      feedbackEl.innerHTML = '<p class="form-error">Please complete all required fields.</p>';
      return;
    }
    if (password.length < 6) {
      feedbackEl.innerHTML = '<p class="form-error">Password must be at least 6 characters long.</p>';
      return;
    }
    if (password !== confirm) {
      feedbackEl.innerHTML = '<p class="form-error">Passwords do not match.</p>';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating account...';

    try {
      const data = await registerUser({ fullName, email, password });
      if (data?.session) {
        window.location.replace('/src/pages/home/home.html');
        return;
      }
      feedbackEl.innerHTML = `
        <p class="form-success">
          Account created! Please check your email inbox to confirm your email address before signing in.
        </p>
      `;
      form.reset();
    } catch (err) {
      feedbackEl.innerHTML = `<p class="form-error">${escapeHtml(err.message || 'Unable to register account.')}</p>`;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Account';
    }
  });
}

initRegister();
