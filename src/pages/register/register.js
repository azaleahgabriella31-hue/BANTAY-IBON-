import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml } from '../../shared/js/utils/pure-logic.js';
import { registerUser, loginUser } from '../../shared/js/auth/auth-service.js';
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

  const togglePasswordBtn = document.getElementById('toggle-reg-password');
  const toggleConfirmBtn = document.getElementById('toggle-reg-confirm');

  function setupEyeToggle(btn, input) {
    if (!btn || !input) return;
    btn.addEventListener('click', () => {
      const isPass = input.type === 'password';
      input.type = isPass ? 'text' : 'password';
      const openIcon = btn.querySelector('.eye-open-icon');
      const closedIcon = btn.querySelector('.eye-closed-icon');
      if (openIcon) openIcon.classList.toggle('hidden', isPass);
      if (closedIcon) closedIcon.classList.toggle('hidden', !isPass);
      btn.setAttribute('aria-label', isPass ? 'Hide password' : 'Show password');
      btn.setAttribute('title', isPass ? 'Hide password' : 'Show password');
    });
  }

  setupEyeToggle(togglePasswordBtn, passInput);
  setupEyeToggle(toggleConfirmBtn, confirmInput);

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
      await registerUser({ fullName, email, password });
      
      // Automatically log the user in immediately so they don't get stuck on email verification
      try {
        await loginUser({ email, password });
        window.location.replace('/src/pages/home/home.html');
        return;
      } catch {
        // If login fails right away, prompt user to sign in
      }

      feedbackEl.innerHTML = `
        <p class="form-success">
          Account created successfully! Please click <a href="/src/pages/login/login.html" style="text-decoration:underline; font-weight:600; color:inherit;">Sign In</a> to log into your account.
        </p>
      `;
      form.reset();
    } catch (err) {
      let msg = err.message || 'Unable to register account.';
      if (msg.toLowerCase().includes('rate limit') || msg.toLowerCase().includes('over_email_send_rate_limit')) {
        msg = 'Email rate limit exceeded (Supabase free tier allows ~3 emails/hour). You can disable email confirmations in Supabase Dashboard → Authentication → Providers → Email by turning off "Confirm email", or sign in directly if your account was already created.';
      }
      feedbackEl.innerHTML = `<p class="form-error">${escapeHtml(msg)}</p>`;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Account';
    }
  });
}

initRegister();
