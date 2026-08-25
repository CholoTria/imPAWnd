// login.js - Client side logic for Login Page

// ── TOAST NOTIFICATION SYSTEM ─────────────────────────────────────────────────
function showToast(type, title, message, duration = 4000) {
  if (!document.getElementById('toast-container')) {
    const style = document.createElement('style');
    style.textContent = `
      #toast-container { position:fixed; top:20px; right:20px; z-index:99999; display:flex; flex-direction:column; gap:10px; pointer-events:none; }
      .toast { pointer-events:all; display:flex; align-items:flex-start; gap:12px; min-width:320px; max-width:400px; background:#fff; border-radius:16px; padding:14px 16px; box-shadow:0 10px 40px rgba(0,0,0,0.12),0 2px 8px rgba(0,0,0,0.06); border-left:4px solid #3b82f6; transform:translateX(calc(100% + 30px)); opacity:0; transition:transform 0.4s cubic-bezier(0.34,1.56,0.64,1),opacity 0.3s ease; position:relative; overflow:hidden; }
      .toast.show { transform:translateX(0); opacity:1; }
      .toast.hide { transform:translateX(calc(100% + 30px)); opacity:0; transition:transform 0.3s ease,opacity 0.3s ease; }
      .toast.success { border-left-color:#10b981; } .toast.error { border-left-color:#ef4444; } .toast.warning { border-left-color:#f59e0b; } .toast.info { border-left-color:#3b82f6; }
      .toast-icon { width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex-shrink:0; font-size:16px; font-weight:700; }
      .toast.success .toast-icon { background:#ecfdf5; color:#10b981; } .toast.error .toast-icon { background:#fef2f2; color:#ef4444; } .toast.warning .toast-icon { background:#fffbeb; color:#f59e0b; } .toast.info .toast-icon { background:#eff6ff; color:#3b82f6; }
      .toast-title { font-weight:700; font-size:13px; color:#0f172a; line-height:1.4; font-family:'Inter',sans-serif; }
      .toast-msg { font-size:12px; color:#64748b; line-height:1.5; margin-top:2px; font-family:'Inter',sans-serif; }
      .toast-close { margin-left:auto; flex-shrink:0; cursor:pointer; color:#94a3b8; background:none; border:none; font-size:18px; line-height:1; padding:0 2px; transition:color 0.15s; }
      .toast-close:hover { color:#475569; }
      .toast-progress { position:absolute; bottom:0; left:0; height:3px; border-radius:0 0 16px 16px; animation:toast-shrink linear forwards; }
      .toast.success .toast-progress { background:#10b981; } .toast.error .toast-progress { background:#ef4444; } .toast.warning .toast-progress { background:#f59e0b; } .toast.info .toast-progress { background:#3b82f6; }
      @keyframes toast-shrink { from { width:100%; } to { width:0%; } }
    `;
    document.head.appendChild(style);
    const container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <div class="toast-icon">${icons[type] || 'ℹ'}</div>
    <div style="flex:1;min-width:0;">
      <div class="toast-title">${title}</div>
      ${message ? `<div class="toast-msg">${message}</div>` : ''}
    </div>
    <button class="toast-close" onclick="this.closest('.toast').remove()">&times;</button>
    <div class="toast-progress" style="animation-duration:${duration}ms"></div>
  `;
  container.appendChild(toast);
  requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('show')));
  setTimeout(() => { toast.classList.add('hide'); setTimeout(() => toast.remove(), 350); }, duration);
}

document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('login-form');
  const passwordInput = document.getElementById('password');
  const togglePasswordBtn = document.getElementById('toggle-password');
  const eyeOpenIcon = document.getElementById('eye-open-icon');
  const eyeClosedIcon = document.getElementById('eye-closed-icon');
  const submitBtn = loginForm ? loginForm.querySelector('button[type="submit"]') : null;

  // Toggle Password Visibility
  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener('click', () => {
      const isPassword = passwordInput.getAttribute('type') === 'password';
      passwordInput.setAttribute('type', isPassword ? 'text' : 'password');
      
      // Toggle eye icons: show open eye when revealed as text, show eye-with-slash when masked as password
      if (isPassword) {
        eyeOpenIcon.classList.remove('hidden');
        eyeClosedIcon.classList.add('hidden');
      } else {
        eyeOpenIcon.classList.add('hidden');
        eyeClosedIcon.classList.remove('hidden');
      }
    });
  }

  // Handle Form Submission
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const email = document.getElementById('email').value.trim();
      const password = passwordInput.value;

      if (!email || !password) {
        showToast('warning', 'Missing Fields', 'Please fill in your email and password.');
        return;
      }

      // Loading state
      let originalBtnText = '';
      if (submitBtn) {
        originalBtnText = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = `
          <svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-white inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          Logging in...
        `;
      }

      try {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email, password }),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || 'Login failed.');
        }

        // Clear any old stored sessions in both storages first
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('user');
        sessionStorage.removeItem('access_token');
        sessionStorage.removeItem('refresh_token');
        sessionStorage.removeItem('user');

        // Store tokens based on Remember Me preference
        const rememberMe = document.getElementById('remember-me')?.checked;
        const targetStorage = rememberMe ? localStorage : sessionStorage;

        targetStorage.setItem('access_token', result.access_token);
        targetStorage.setItem('refresh_token', result.refresh_token);
        targetStorage.setItem('user', JSON.stringify(result.user));

        // Redirect based on user role
        const role = (result.user.role || '').toLowerCase();
        if (role === 'resident') {
          window.location.href = '/dashboard/user-dashboard.html';
        } else if (role === 'admin' || role === 'staff') {
          window.location.href = '/admin/report-management.html';
        } else if (role === 'dog catcher') {
          window.location.href = '/dashboard/catcher-dashboard.html';
        } else if (role === 'pound caretaker' || role === 'caretaker' || role === 'pound_caretaker' || role === 'poundcaretaker') {
          window.location.href = '/dashboard/caretaker-dashboard.html';
        } else {
          window.location.href = '/index.html';
        }

      } catch (err) {
        console.error('Login error:', err);
        showToast('error', 'Login Failed', err.message || 'An unexpected error occurred. Please try again.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnText;
        }
      }
    });
  }
});
