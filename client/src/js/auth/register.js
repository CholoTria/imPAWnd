// register.js - Client side logic for Registration Page

// ── TOAST NOTIFICATION SYSTEM ─────────────────────────────────────────────────
function showToast(type, title, message, duration = 4000) {
  // Inject container + styles once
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
  const registerForm = document.getElementById('register-form');
  const passwordInput = document.getElementById('password');
  const togglePasswordBtn = document.getElementById('toggle-password');
  const eyeOpenIcon = document.getElementById('eye-open-icon');
  const eyeClosedIcon = document.getElementById('eye-closed-icon');
  const submitBtn = registerForm ? registerForm.querySelector('button[type="submit"]') : null;

  // Toggle Password Visibility
  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener('click', () => {
      const isPassword = passwordInput.getAttribute('type') === 'password';
      passwordInput.setAttribute('type', isPassword ? 'text' : 'password');
      
      // Toggle eye icons
      if (isPassword) {
        eyeOpenIcon.classList.add('hidden');
        eyeClosedIcon.classList.remove('hidden');
      } else {
        eyeOpenIcon.classList.remove('hidden');
        eyeClosedIcon.classList.add('hidden');
      }
    });
  }

  // Password strength meter
  const strengthBar = document.getElementById('password-strength-bar');
  const strengthLabel = document.getElementById('password-strength-label');

  function getPasswordStrength(password) {
    if (!password) return { label: 'Enter a password', color: '#e2e8f0', width: '0%' };
    let score = 0;
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^a-zA-Z0-9]/.test(password)) score++;
    if (score <= 2) return { label: 'Weak — add numbers, symbols, or mixed case', color: '#ef4444', width: '25%' };
    if (score === 3) return { label: 'Fair — getting better', color: '#f59e0b', width: '50%' };
    if (score === 4) return { label: 'Good password', color: '#3b82f6', width: '75%' };
    return { label: 'Strong password', color: '#10b981', width: '100%' };
  }

  if (passwordInput && strengthBar && strengthLabel) {
    passwordInput.addEventListener('input', () => {
      const s = getPasswordStrength(passwordInput.value);
      strengthBar.style.width = s.width;
      strengthBar.style.backgroundColor = s.color;
      strengthLabel.textContent = s.label;
      strengthLabel.style.color = s.width === '0%' ? '#64748b' : s.color;
    });
  }

  const phoneInput = document.getElementById('phone_number');
  if (phoneInput) {
    phoneInput.addEventListener('input', (e) => {
      // Remove any non-digits
      e.target.value = e.target.value.replace(/\D/g, '');
    });
  }

  function showIdPreview(zone, file) {
    const preview = zone.querySelector('.id-preview');
    if (!file || !preview) return;
    const reader = new FileReader();
    reader.onload = e => {
      preview.src = e.target.result;
      zone.classList.add('has-preview');
      preview.onclick = ev => {
        ev.stopPropagation();
        if (typeof openImageLightbox === 'function') openImageLightbox(preview.src);
      };
    };
    reader.readAsDataURL(file);
  }

  function clearIdPreview(zone, fileNameSpan) {
    const preview = zone.querySelector('.id-preview');
    zone.classList.remove('has-preview');
    if (preview) {
      preview.removeAttribute('src');
      preview.onclick = null;
    }
    if (fileNameSpan) {
      fileNameSpan.textContent = 'No file chosen';
      fileNameSpan.classList.add('text-slate-400');
      fileNameSpan.classList.remove('text-blue-600', 'font-semibold');
    }
  }

  // File Upload Drag and Drop Interactivity
  const dragZones = document.querySelectorAll('.drag-zone');

  dragZones.forEach(zone => {
    const fileInput = zone.querySelector('input[type="file"]');
    const fileNameSpan = zone.querySelector('.file-name');

    // Trigger file select click when zone is clicked
    zone.addEventListener('click', (e) => {
      if (e.target.closest('.id-preview')) return;
      fileInput.click();
    });

    // Prevent default behaviors for drag events
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
      zone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
      }, false);
    });

    // Add/remove drag-over highlighting styles
    ['dragenter', 'dragover'].forEach(eventName => {
      zone.addEventListener(eventName, () => {
        zone.classList.add('border-blue-500', 'bg-blue-50/40');
        zone.classList.remove('border-slate-200');
      }, false);
    });

    // Add/remove drag-over highlighting styles on leave/drop
    ['dragleave', 'drop'].forEach(eventName => {
      zone.addEventListener(eventName, () => {
        zone.classList.remove('border-blue-500', 'bg-blue-50/40');
        zone.classList.add('border-slate-200');
      }, false);
    });

    // Handle dropped files
    zone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt.files;

      if (files.length > 0) {
        fileInput.files = files;
        updateFileNameDisplay(files[0].name, fileNameSpan);
        showIdPreview(zone, files[0]);
      }
    });

    // Handle standard file selection
    fileInput.addEventListener('change', (e) => {
      const files = e.target.files;
      if (files.length > 0) {
        updateFileNameDisplay(files[0].name, fileNameSpan);
        showIdPreview(zone, files[0]);
      } else {
        clearIdPreview(zone, fileNameSpan);
      }
    });

    // Handle remove button click
    const removeBtn = zone.querySelector('.remove-id-btn');
    if (removeBtn) {
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.value = '';
        clearIdPreview(zone, fileNameSpan);
      });
    }
  });

  function updateFileNameDisplay(name, spanElement) {
    spanElement.textContent = name;
    spanElement.classList.remove('text-slate-400');
    spanElement.classList.add('text-blue-600', 'font-semibold');
  }

  // Handle Form Submission
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      // Retrieve field values
      const givenName = document.getElementById('given_name').value.trim();
      const lastName = document.getElementById('last_name').value.trim();
      const middleName = document.getElementById('middle_name').value.trim();
      const sex = document.getElementById('sex').value;
      const phoneNumber = document.getElementById('phone_number').value.trim();
      const email = document.getElementById('email').value.trim();
      const houseNumber = document.getElementById('house_number').value.trim();
      const street = document.getElementById('street').value.trim();
      const barangay = document.getElementById('barangay').value;
      const idType = document.getElementById('id_type').value;
      const idFront = document.getElementById('id_front').files[0];
      const idBack = document.getElementById('id_back').files[0];
      const password = passwordInput.value;

      // Basic field checks
      if (!givenName || !lastName || !sex || !phoneNumber || !email || !houseNumber || !street || !barangay || !idType || !idFront || !idBack || !password) {
        showToast('warning', 'Missing Fields', 'Please fill in all fields and upload both ID front and back photos.');
        return;
      }

      if (phoneNumber.length !== 11) {
        showToast('warning', 'Invalid Phone Number', 'Phone number must be exactly 11 digits (e.g. 09123456789).');
        return;
      }

      if (password.length < 8) {
        showToast('warning', 'Password Too Short', 'Password must be at least 8 characters long.');
        return;
      }

      // Create FormData object
      const formData = new FormData();
      formData.append('given_name', givenName);
      formData.append('last_name', lastName);
      formData.append('middle_name', middleName);
      formData.append('sex', sex);
      formData.append('phone_number', phoneNumber);
      formData.append('email', email);
      formData.append('house_number', houseNumber);
      formData.append('street', street);
      formData.append('barangay', barangay);
      formData.append('id_type', idType);
      formData.append('id_front', idFront);
      formData.append('id_back', idBack);
      formData.append('password', password);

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
          Uploading IDs & Creating Account...
        `;
      }

      try {
        const response = await fetch('/api/auth/register', {
          method: 'POST',
          body: formData,
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || 'Failed to create account.');
        }

        showToast('success', 'Account Created!', 'Redirecting you to log in...');
        setTimeout(() => window.location.href = 'login.html', 1800);

      } catch (err) {
        console.error('Registration error:', err);
        showToast('error', 'Registration Failed', err.message || 'An unexpected error occurred. Please try again.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnText;
        }
      }
    });
  }
});
