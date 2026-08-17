/**
 * Forgot Password Flow — modal-based email request + reset password modal
 * Mirrors the email-verified-modal.js pattern: injects no markup, uses existing modal HTML,
 * auto-initializes on DOMContentLoaded.
 */
(function () {
  const FORGOT_MODAL_ID = 'forgot-password-modal';
  const RESET_MODAL_ID = 'reset-password-modal';

  // ── Helpers ──────────────────────────────────────────────────
  const $ = (id) => document.getElementById(id);

  function showModal(id) {
    const el = $(id);
    if (el) el.classList.remove('hidden');
  }

  function hideModal(id) {
    const el = $(id);
    if (el) el.classList.add('hidden');
  }

  function clearModal(id) {
    const form = $(id === 'forgot-password-modal' ? 'forgot-password-form' : 'reset-password-form');
    if (form) form.reset();
    $(`${id === 'forgot-password-modal' ? 'forgot-error' : 'reset-error'}`)?.classList.add('hidden');
    $(`${id === 'forgot-password-modal' ? 'forgot-success' : 'reset-success'}`)?.classList.add('hidden');
  }

  function setMessage(id, message, type = 'error') {
    const el = $(id);
    if (!el) return;
    el.textContent = message;
    el.className = `text-sm ${type === 'error' ? 'text-rose-600' : 'text-emerald-600'} ${message ? '' : 'hidden'}`;
  }

  function setLoading(btn, loading, originalText) {
    if (loading) {
      btn.disabled = true;
      btn.dataset.originalText = originalText || btn.textContent;
      btn.textContent = 'Sending…';
    } else {
      btn.disabled = false;
      btn.textContent = btn.dataset.originalText || originalText;
    }
  }

  // ── API Calls ────────────────────────────────────────────────
  async function sendResetLink(email) {
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase() })
    });
    return res.json();
  }

  async function submitResetPassword(token, newPassword, confirmPassword) {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, new_password: newPassword, confirm_password: confirmPassword })
    });
    return res.json();
  }

  // ── Modal Management ────────────────────────────────────────
  function openForgotModal() {
    clearModal('forgot-password-modal');
    showModal(FORGOT_MODAL_ID);
    // Focus email input after animation
    setTimeout(() => $('reset-email')?.focus(), 150);
  }

  function closeForgotModal() {
    hideModal(FORGOT_MODAL_ID);
  }

  function openResetModal(token) {
    clearModal('reset-password-modal');
    $('reset-token').value = token;
    showModal(RESET_MODAL_ID);
    setTimeout(() => $('new-password')?.focus(), 150);
  }

  function closeResetModal() {
    hideModal(RESET_MODAL_ID);
  }

  // ── Event Handlers ──────────────────────────────────────────
  async function handleForgotSubmit(e) {
    e.preventDefault();
    const btn = $('send-reset-btn');
    const email = $('reset-email').value.trim().toLowerCase();

    if (!email) {
      setMessage('forgot-error', 'Please enter your email address.');
      $('reset-email').focus();
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(email)) {
      setMessage('forgot-error', 'Please enter a valid email address.');
      $('reset-email').focus();
      return;
    }

    setMessage('forgot-error', '');
    setMessage('forgot-success', '');
    setLoading(btn, true);

    try {
      const data = await sendResetLink(email);
      if (data.error) {
        // API returns generic success even for non-existent emails; show error only on real failures
        setMessage('forgot-error', data.error);
        return;
      }
      setMessage('forgot-success', data.message || 'If an account exists, a password reset link has been sent.');
      // Auto-close after 3s
      setTimeout(() => {
        closeForgotModal();
        // Optionally open login again (already on login page)
      }, 3000);
    } catch (err) {
      console.error('Forgot password error:', err);
      setMessage('forgot-error', 'Failed to send reset link. Please try again.');
    } finally {
      setLoading(btn, false);
    }
  }

  async function handleResetSubmit(e) {
    e.preventDefault();
    const btn = $('reset-submit-btn');
    const token = $('reset-token').value;
    const newPassword = $('new-password').value;
    const confirmPassword = $('confirm-password').value;

    if (!newPassword || !confirmPassword) {
      setMessage('reset-error', 'Please fill in both password fields.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage('reset-error', 'Passwords do not match.');
      $('confirm-password').focus();
      return;
    }
    if (newPassword.length < 8) {
      setMessage('reset-error', 'Password must be at least 8 characters.');
      $('new-password').focus();
      return;
    }
    if (newPassword.length > 23) {
      setMessage('reset-error', 'Password cannot exceed 23 characters.');
      $('new-password').focus();
      return;
    }

    setMessage('reset-error', '');
    setMessage('reset-success', '');
    setLoading(btn, true);

    try {
      const data = await submitResetPassword(token, newPassword, confirmPassword);
      if (data.error) {
        setMessage('reset-error', data.error);
        return;
      }
      setMessage('reset-success', data.message || 'Password has been reset successfully.');
      // Close modal and redirect to login after a short delay
      setTimeout(() => {
        closeResetModal();
        window.location.href = 'login.html';
      }, 2000);
    } catch (err) {
      console.error('Reset password error:', err);
      setMessage('reset-error', 'Failed to reset password. Please try again.');
    } finally {
      setLoading(btn, false);
    }
  }

  // ── Auto-open reset modal if token present in URL ────────────
  function checkForResetToken() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token') || params.get('recovery_token');
    if (token) {
      openResetModal(token);
      // Clean URL without reload
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, document.title, cleanUrl);
    }
  }

  // ── Bind Events ──────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    // Open forgot modal
    $('forgot-password-link')?.addEventListener('click', (e) => {
      e.preventDefault();
      openForgotModal();
    });

    // Close modals
    $('close-forgot-modal')?.addEventListener('click', closeForgotModal);
    $('forgot-password-overlay')?.addEventListener('click', closeForgotModal);
    $('back-to-login')?.addEventListener('click', closeForgotModal);

    $('close-reset-modal')?.addEventListener('click', closeResetModal);
    $('reset-password-overlay')?.addEventListener('click', closeResetModal);
    $('back-to-login-from-reset')?.addEventListener('click', closeResetModal);

    // Form submissions
    $('forgot-password-form')?.addEventListener('submit', handleForgotSubmit);
    $('reset-password-form')?.addEventListener('submit', handleResetSubmit);

    // Auto-open reset modal if token in URL
    checkForResetToken();
  });
})();