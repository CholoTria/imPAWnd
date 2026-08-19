/**
 * Email verified success modal — matches site design.
 * Call showEmailVerifiedSuccessModal() or include on pages with ?email_verified=1
 */
(function () {
  const MODAL_ID = 'email-verified-success-modal';

  function ensureModal() {
    if (document.getElementById(MODAL_ID)) return;

    const overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'hidden fixed inset-0 z-[99999] flex items-center justify-center bg-slate-900/45 backdrop-blur-[3px] p-4';
    overlay.innerHTML = `
      <div class="relative bg-white rounded-3xl max-w-md w-full p-8 border border-slate-100 shadow-2xl text-center">
        <div class="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6">
          <svg xmlns="http://www.w3.org/2000/svg" class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
          </svg>
        </div>
        <h2 class="text-2xl font-extrabold text-slate-900 mb-2">Email Verified!</h2>
        <p class="text-slate-500 text-sm mb-6 leading-relaxed">
          Your email address has been successfully verified. You can now access your dashboard.
        </p>
        <button type="button" id="email-verified-okay-btn"
          class="w-full py-3.5 px-6 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-lg shadow-blue-500/20 transition-all">
          Okay
        </button>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.addEventListener('click', e => {
      if (e.target === overlay) closeEmailVerifiedSuccessModal();
    });
    document.getElementById('email-verified-okay-btn')?.addEventListener('click', closeEmailVerifiedSuccessModal);
  }

  function showEmailVerifiedSuccessModal() {
    ensureModal();
    const modal = document.getElementById(MODAL_ID);
    if (modal) modal.classList.remove('hidden');

    if (window.SmartRefresh) {
      window.SmartRefresh.notify('users', { action: 'email_verified' });
    }
  }

  function closeEmailVerifiedSuccessModal() {
    const modal = document.getElementById(MODAL_ID);
    if (modal) modal.classList.add('hidden');

    // Clean URL param if present
    const url = new URL(window.location.href);
    if (url.searchParams.has('email_verified')) {
      url.searchParams.delete('email_verified');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }

    sessionStorage.removeItem('awaiting_email_verification');
  }

  function maybeShowFromUrl() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('email_verified') === '1') {
      showEmailVerifiedSuccessModal();
    }
  }

  window.showEmailVerifiedSuccessModal = showEmailVerifiedSuccessModal;
  window.closeEmailVerifiedSuccessModal = closeEmailVerifiedSuccessModal;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', maybeShowFromUrl);
  } else {
    maybeShowFromUrl();
  }
})();
