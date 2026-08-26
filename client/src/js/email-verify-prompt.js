/**
 * Email verification PROMPT — shown when a logged-in user's email
 * is not yet verified. Mirrors email-verified-modal.js (inject markup
 * via JS, auto-run). Loaded on the profile/dashboard and the
 * report form so the prompt appears wherever the resident lands.
 */
(function () {
  const MODAL_ID = 'email-verification-modal';

  function ensureModal() {
    if (document.getElementById(MODAL_ID)) return;

    const overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'hidden fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/45 backdrop-blur-[3px] p-4';
    overlay.innerHTML = `
      <div class="relative bg-white rounded-3xl max-w-md w-full p-8 border border-slate-100 shadow-2xl text-center space-y-6">
        <button id="email-verification-close" class="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
        <div class="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto text-3xl font-extrabold animate-bounce">
          📧
        </div>
        <div class="space-y-2">
          <h2 class="text-2xl font-black text-slate-900 leading-tight">Please Verify E-mail Account</h2>
          <p class="text-slate-500 text-sm leading-relaxed">
            Your email account is used for password resets and notifications. Check your email and spam.
          </p>
        </div>
        <div class="space-y-3">
          <button id="resend-modal-btn" class="w-full py-3.5 px-6 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-all cursor-pointer">
            Send Verification Email Again
          </button>
          <button id="verify-modal-btn" class="w-full py-3 px-6 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl transition-all cursor-pointer">
            I've Verified My Email
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.addEventListener('click', e => {
      if (e.target === overlay) overlay.classList.add('hidden');
    });
    document.getElementById('email-verification-close')?.addEventListener('click', () => overlay.classList.add('hidden'));
    document.getElementById('resend-modal-btn')?.addEventListener('click', handleResendVerification);
    document.getElementById('verify-modal-btn')?.addEventListener('click', handleVerifyModalOkay);
  }

  function getToken() {
    return sessionStorage.getItem('access_token') || localStorage.getItem('access_token');
  }

  // Self-contained toast so behavior is identical across pages
  // (some pages use showToast(message, type), others showToast(type, title, message)).
  function pvToast(type, title, message) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const colors = {
      success: 'bg-emerald-600',
      error:   'bg-rose-600',
      warning: 'bg-amber-600',
      info:    'bg-blue-600',
    };
    const icons = {
      success: '<path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>',
      error:   '<path stroke-linecap="round" stroke-linejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"/>',
      warning: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>',
      info:    '<path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>',
    };
    const toast = document.createElement('div');
    toast.className = `toast pointer-events-auto flex items-center gap-3 px-5 py-3.5 rounded-2xl text-white text-sm font-semibold shadow-xl ${colors[type] || 'bg-blue-600'} max-w-xs`;
    toast.innerHTML = `
      <svg class="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">${icons[type] || icons.info}</svg>
      <span><strong>${title}</strong>${message ? `<br><span class="font-normal opacity-90">${message}</span>` : ''}</span>
    `;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
  }

  async function checkEmailVerification() {
    // Only auto-open email verification modal on user-dashboard.html
    const pathname = window.location.pathname.toLowerCase();
    if (!pathname.endsWith('user-dashboard.html')) return;

    const token = getToken();
    if (!token) return;
    try {
      const res = await fetch('/api/auth/status', {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (!res.ok) return;
      const data = await res.json();
      const isVerified = data.user ? data.user.email_verified : data.email_verified;
      if (isVerified === false) {
        ensureModal();
        const modal = document.getElementById(MODAL_ID);
        if (modal) modal.classList.remove('hidden');
      }
    } catch (_) {}
  }

  async function handleVerifyModalOkay() {
    const btn = document.getElementById('verify-modal-btn');
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Checking…';

    try {
      const res = await fetch('/api/auth/status', {
        headers: { 'Authorization': 'Bearer ' + getToken() }
      });
      if (!res.ok) throw new Error();
      const data = await res.json();

      if (data.email_verified === true) {
        const localUser = JSON.parse(sessionStorage.getItem('user') || localStorage.getItem('user') || '{}');
        localUser.email_verified = true;
        if (sessionStorage.getItem('user')) sessionStorage.setItem('user', JSON.stringify(localUser));
        if (localStorage.getItem('user')) localStorage.setItem('user', JSON.stringify(localUser));

        document.getElementById(MODAL_ID).classList.add('hidden');
        if (typeof showEmailVerifiedSuccessModal === 'function') {
          showEmailVerifiedSuccessModal();
        } else {
          pvToast('success', 'Email Verified!', 'Welcome to your dashboard.');
        }
      } else {
        pvToast('warning', 'Not Verified Yet', 'Please check your inbox and click "Verify Email Address" first.');
      }
    } catch (err) {
      pvToast('error', 'Connection Error', 'Failed to connect to the server. Please try again.');
    } finally {
      btn.disabled = false;
      btn.textContent = originalText;
    }
  }

  async function handleResendVerification() {
    const btn = document.getElementById('resend-modal-btn');
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Sending…';

    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + getToken(),
          'Content-Type': 'application/json'
        }
      });
      if (!res.ok) throw new Error();
      pvToast('success', 'Verification Email Sent!', 'Please check your inbox and spam folder.');
    } catch (err) {
      pvToast('error', 'Failed to Send', 'Could not resend verification email. Please try again later.');
    } finally {
      btn.disabled = false;
      btn.textContent = originalText;
    }
  }

  window.checkEmailVerification = checkEmailVerification;
  window.handleVerifyModalOkay = handleVerifyModalOkay;
  window.handleResendVerification = handleResendVerification;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      ensureModal();
      checkEmailVerification();
    });
  } else {
    ensureModal();
    checkEmailVerification();
  }
})();
