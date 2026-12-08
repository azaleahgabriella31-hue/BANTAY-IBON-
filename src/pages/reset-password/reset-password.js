import { initPublicPage } from '../../shared/js/app-init.js';
import { escapeHtml, extractAuthUrlError, parsePasswordRecoveryInput } from '../../shared/js/utils/pure-logic.js';
import { getSession, onAuthStateChange, updatePassword, verifyRecoveryFromInput } from '../../shared/js/auth/auth-service.js';

function setupEyeToggle(btn, input, showLabel, hideLabel) {
  if (!btn || !input) return;
  btn.addEventListener('click', () => {
    const isPass = input.type === 'password';
    input.type = isPass ? 'text' : 'password';
    const openIcon = btn.querySelector('.eye-open-icon');
    const closedIcon = btn.querySelector('.eye-closed-icon');
    if (openIcon) openIcon.classList.toggle('hidden', isPass);
    if (closedIcon) closedIcon.classList.toggle('hidden', !isPass);
    btn.setAttribute('aria-label', isPass ? hideLabel : showLabel);
    btn.setAttribute('title', isPass ? hideLabel : showLabel);
  });
}

async function initResetPassword() {
  await initPublicPage({ pageKey: 'reset-password' });

  const statusEl = document.getElementById('recovery-status');
  const fallbackBox = document.getElementById('recovery-fallback-box');
  const linkInput = document.getElementById('recovery-link-input');
  const verifyLinkBtn = document.getElementById('verify-recovery-link-btn');
  const linkFeedbackEl = document.getElementById('recovery-link-feedback');
  const form = document.getElementById('reset-form');
  const passInput = document.getElementById('reset-password');
  const confirmInput = document.getElementById('reset-confirm');
  const feedbackEl = document.getElementById('reset-feedback');
  const submitBtn = document.getElementById('reset-submit-btn');

  setupEyeToggle(
    document.getElementById('toggle-reset-password'),
    passInput,
    'Show new password',
    'Hide new password'
  );
  setupEyeToggle(
    document.getElementById('toggle-reset-confirm'),
    confirmInput,
    'Show confirm password',
    'Hide confirm password'
  );

  let hasRecoverySession = false;

  const markVerified = () => {
    hasRecoverySession = true;
    statusEl.innerHTML = '<p class="form-success">Recovery session verified. You may now set your new password.</p>';
    if (fallbackBox) fallbackBox.hidden = true;
    if (linkFeedbackEl) linkFeedbackEl.innerHTML = '';
  };

  const urlError = extractAuthUrlError(window.location);

  onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' || (session && !hasRecoverySession)) {
      markVerified();
    }
  });

  const checkSession = async () => {
    let session = await getSession().catch(() => null);

    if (!session && !urlError) {
      const parsedFromPageUrl = parsePasswordRecoveryInput(window.location.href);
      if (parsedFromPageUrl.kind !== 'invalid' && parsedFromPageUrl.kind !== 'error') {
        try {
          session = await verifyRecoveryFromInput(window.location.href);
          if (window.history?.replaceState) {
            window.history.replaceState(null, '', window.location.pathname);
          }
        } catch (err) {
          statusEl.innerHTML = `
            <p class="form-error">
              ${escapeHtml(err.message || 'This password reset link is invalid or expired. Please request a fresh recovery link.')}
            </p>
          `;
          if (fallbackBox) fallbackBox.hidden = false;
          return;
        }
      }
    }

    if (session) {
      markVerified();
    } else if (urlError) {
      statusEl.innerHTML = `
        <p class="form-error">
          ${escapeHtml(urlError.message)}
        </p>
      `;
      if (fallbackBox) fallbackBox.hidden = false;
    } else {
      hasRecoverySession = false;
      statusEl.innerHTML = `
        <p class="form-hint">
          Open this page using the recovery link sent to your email so your reset token can be verified.
        </p>
      `;
      if (fallbackBox) fallbackBox.hidden = false;
    }
  };

  await checkSession();

  if (verifyLinkBtn && linkInput) {
    verifyLinkBtn.addEventListener('click', async () => {
      if (linkFeedbackEl) linkFeedbackEl.innerHTML = '';
      const raw = linkInput.value.trim();
      if (!raw) {
        if (linkFeedbackEl) {
          linkFeedbackEl.innerHTML = '<p class="form-error">Please paste the recovery link or 404 redirect URL first.</p>';
        }
        return;
      }

      verifyLinkBtn.disabled = true;
      verifyLinkBtn.textContent = 'Verifying...';

      try {
        await verifyRecoveryFromInput(raw);
        markVerified();
        linkInput.value = '';
        feedbackEl.innerHTML = '';
      } catch (err) {
        if (linkFeedbackEl) {
          linkFeedbackEl.innerHTML = `<p class="form-error">${escapeHtml(err.message || 'Unable to verify recovery link. Please request a fresh recovery email.')}</p>`;
        }
      } finally {
        verifyLinkBtn.disabled = false;
        verifyLinkBtn.textContent = 'Verify Link';
      }
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedbackEl.innerHTML = '';

    if (!hasRecoverySession) {
      const latestSession = await getSession().catch(() => null);
      if (latestSession) {
        markVerified();
      } else {
        if (fallbackBox) fallbackBox.open = true;
        feedbackEl.innerHTML = '<p class="form-error">Your recovery session is not verified yet. Open your recovery link or paste it in the verification box above first.</p>';
        return;
      }
    }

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
      feedbackEl.innerHTML = '<p class="form-success">Your password has been updated. Redirecting...</p>';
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

