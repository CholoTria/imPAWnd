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
      
      // Toggle eye icons: show open eye when revealed as text, show eye-with-slash when masked as password
      if (isPassword) {
        eyeOpenIcon.classList.remove('hidden');
        eyeClosedIcon.classList.add('hidden');
        eyeOpenIcon.style.display = 'block';
        eyeClosedIcon.style.display = 'none';
      } else {
        eyeOpenIcon.classList.add('hidden');
        eyeClosedIcon.classList.remove('hidden');
        eyeOpenIcon.style.display = 'none';
        eyeClosedIcon.style.display = 'block';
      }
    });
  }


  // Password strength meter
  const strengthMeter = document.getElementById('strength-meter');
  const strengthText = document.getElementById('strength-text');
  const bars = [
    document.getElementById('strength-bar-1'),
    document.getElementById('strength-bar-2'),
    document.getElementById('strength-bar-3'),
    document.getElementById('strength-bar-4')
  ];

  if (passwordInput && strengthMeter && strengthText) {
    passwordInput.addEventListener('input', function() {
      const val = this.value;
      if (!val) {
        strengthMeter.classList.add('hidden');
        return;
      }
      strengthMeter.classList.remove('hidden');

      let score = 0;
      if (val.length >= 8) score++;
      if (/[A-Z]/.test(val)) score++;
      if (/[a-z]/.test(val)) score++;
      if (/[0-9]/.test(val)) score++;
      if (/[^A-Za-z0-9]/.test(val)) score++;

      // Reset bars
      bars.forEach(bar => {
        bar.className = 'h-full w-1/4 rounded-full transition-all duration-300 bg-slate-100';
      });

      if (score <= 2) {
        bars[0].classList.replace('bg-slate-100', 'bg-red-500');
        strengthText.textContent = 'Strength: Weak';
        strengthText.className = 'text-[10px] font-bold mt-1 text-red-500';
      } else if (score === 3) {
        bars[0].classList.replace('bg-slate-100', 'bg-amber-500');
        bars[1].classList.replace('bg-slate-100', 'bg-amber-500');
        strengthText.textContent = 'Strength: Fair';
        strengthText.className = 'text-[10px] font-bold mt-1 text-amber-500';
      } else if (score === 4) {
        bars[0].classList.replace('bg-slate-100', 'bg-blue-500');
        bars[1].classList.replace('bg-slate-100', 'bg-blue-500');
        bars[2].classList.replace('bg-slate-100', 'bg-blue-500');
        strengthText.textContent = 'Strength: Good';
        strengthText.className = 'text-[10px] font-bold mt-1 text-blue-500';
      } else if (score >= 5) {
        bars[0].classList.replace('bg-slate-100', 'bg-emerald-500');
        bars[1].classList.replace('bg-slate-100', 'bg-emerald-500');
        bars[2].classList.replace('bg-slate-100', 'bg-emerald-500');
        bars[3].classList.replace('bg-slate-100', 'bg-emerald-500');
        strengthText.textContent = 'Strength: Strong';
        strengthText.className = 'text-[10px] font-bold mt-1 text-emerald-500';
      }
    });
  }

  // First name: allow Unicode letters (any language), spaces, hyphens, apostrophes, and dot/period (.)
  const givenNameInput = document.getElementById('given_name');
  if (givenNameInput) {
    givenNameInput.addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/[^\p{L}\s\-'.]/gu, '');
    });
  }

  // Last name & Middle name: allow Unicode letters (any language), spaces, hyphens, apostrophes only (no dots)
  ['last_name', 'middle_name'].forEach(id => {
    const input = document.getElementById(id);
    if (input) {
      input.addEventListener('input', (e) => {
        e.target.value = e.target.value.replace(/[^\p{L}\s\-']/gu, '');
      });
    }
  });

  // Address fields: allow Unicode letters, digits, and spaces — block all special characters
  ['house_number', 'street'].forEach(id => {
    const input = document.getElementById(id);
    if (input) {
      input.addEventListener('input', (e) => {
        e.target.value = e.target.value.replace(/[^\p{L}\p{N}\s]/gu, '');
      });
    }
  });

  const phoneInput = document.getElementById('phone_number');
  if (phoneInput) {
    phoneInput.addEventListener('input', (e) => {
      // Keep digits only
      let val = e.target.value.replace(/\D/g, '');
      // Enforce 09 prefix
      if (val.length >= 1 && val[0] !== '0') val = '0' + val;
      if (val.length >= 2 && val[1] !== '9') val = val[0] + '9' + val.slice(2);
      e.target.value = val;
    });
  }

  function showIdPreview(zone, file) {
    const preview = zone.querySelector('.id-preview');
    if (!file || !preview) return;
    zone.classList.remove('border-rose-400', 'bg-rose-50/40');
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

  window.triggerFileUpload = function(inputId, captureMode, event) {
    if (event) {
      event.stopPropagation();
    }
    const input = document.getElementById(inputId);
    if (!input) return;
    if (captureMode) {
      input.setAttribute('capture', captureMode);
    } else {
      input.removeAttribute('capture');
    }
    input.click();
  };

  // ── Live Camera Capture Logic ──
  let cameraStream = null;
  let currentCameraTargetId = null;
  let isCameraInitializing = false;
  let currentFacingMode = 'environment';

  const cameraModalOverlay = document.getElementById('camera-modal-overlay');
  const cameraVideo = document.getElementById('camera-video');
  const cameraCanvas = document.getElementById('camera-canvas');
  const cameraSpinner = document.getElementById('camera-loading-spinner');
  const cameraTitleEl = document.getElementById('camera-modal-title');
  const closeCameraModalBtn = document.getElementById('close-camera-modal-btn');
  const switchCameraBtn = document.getElementById('switch-camera-btn');
  const cameraCancelBtn = document.getElementById('camera-cancel-btn');
  const cameraCaptureBtn = document.getElementById('camera-capture-btn');

  async function startCameraStream(facing) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera access requires HTTPS or http://localhost (Secure Context).');
    }

    if (cameraSpinner) cameraSpinner.classList.remove('hidden');

    if (cameraStream) {
      try {
        cameraStream.getTracks().forEach(track => track.stop());
      } catch (_) {}
      cameraStream = null;
    }

    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
    } catch (firstErr) {
      console.warn('Facing mode constraint failed, falling back to generic video stream:', firstErr);
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
      });
    }

    if (cameraVideo) {
      cameraVideo.muted = true;
      cameraVideo.playsInline = true;
      cameraVideo.srcObject = cameraStream;

      await new Promise((resolve) => {
        if (cameraVideo.readyState >= 2) {
          resolve();
        } else {
          cameraVideo.onloadedmetadata = () => resolve();
          setTimeout(resolve, 800);
        }
      });

      try {
        await cameraVideo.play();
      } catch (pErr) {
        console.warn('[startCameraStream] cameraVideo.play() note:', pErr);
      }
    }

    if (cameraSpinner) cameraSpinner.classList.add('hidden');
  }

  async function toggleCameraFacing() {
    if (isCameraInitializing || !cameraStream) return;
    isCameraInitializing = true;
    currentFacingMode = currentFacingMode === 'environment' ? 'user' : 'environment';
    try {
      await startCameraStream(currentFacingMode);
    } catch (err) {
      console.error('[ToggleCameraError]', err);
      showToast('warning', 'Camera Flip Failed', `Could not switch camera: ${err.message || 'Device camera unavailable'}.`);
    } finally {
      isCameraInitializing = false;
    }
  }

  window.triggerLiveCamera = async function(targetInputId, titleText, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (isCameraInitializing) return;

    isCameraInitializing = true;
    currentCameraTargetId = targetInputId;

    if (cameraTitleEl) cameraTitleEl.textContent = titleText || 'Take Live ID Photo';
    if (cameraModalOverlay) cameraModalOverlay.classList.remove('hidden');

    try {
      await startCameraStream(currentFacingMode);
    } catch (err) {
      console.error('[LiveCameraError]', err);
      showToast('warning', 'Live Camera Fallback', `Camera could not start: ${err.message || err.name || 'Unknown error'}. Switching to file upload.`, 5000);
      closeLiveCamera();
      triggerFileUpload(targetInputId + '_camera', 'environment', event);
    } finally {
      isCameraInitializing = false;
    }
  };

  function closeLiveCamera() {
    isCameraInitializing = false;
    if (cameraStream) {
      try {
        cameraStream.getTracks().forEach(track => track.stop());
      } catch (_) {}
      cameraStream = null;
    }
    if (cameraVideo) cameraVideo.srcObject = null;
    if (cameraModalOverlay) cameraModalOverlay.classList.add('hidden');
    currentCameraTargetId = null;
  }

  function captureCameraSnapshot() {
    if (!cameraVideo || !cameraCanvas || !currentCameraTargetId) return;

    const rawW = cameraVideo.videoWidth || 640;
    const rawH = cameraVideo.videoHeight || 480;
    const containerW = cameraVideo.clientWidth || rawW;
    const containerH = cameraVideo.clientHeight || rawH;
    const containerAspect = containerW / containerH;
    const videoAspect = rawW / rawH;

    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = rawW;
    let sourceHeight = rawH;

    if (videoAspect > containerAspect) {
      sourceWidth = rawH * containerAspect;
      sourceX = (rawW - sourceWidth) / 2;
    } else {
      sourceHeight = rawW / containerAspect;
      sourceY = (rawH - sourceHeight) / 2;
    }

    cameraCanvas.width = sourceWidth;
    cameraCanvas.height = sourceHeight;
    const ctx = cameraCanvas.getContext('2d');
    ctx.drawImage(cameraVideo, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, sourceWidth, sourceHeight);

    const dataUrl = cameraCanvas.toDataURL('image/jpeg', 0.85);
    const arr = dataUrl.split(',');
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    const file = new File([u8arr], `${currentCameraTargetId}_${Date.now()}.jpg`, { type: mime });

    const targetInput = document.getElementById(currentCameraTargetId);
    if (targetInput) {
      try {
        const dt = new DataTransfer();
        dt.items.add(file);
        targetInput.files = dt.files;
      } catch (_) {}

      const zone = targetInput.closest('.drag-zone');
      if (zone) {
        const fileNameSpan = zone.querySelector('.file-name');
        updateFileNameDisplay(file.name, fileNameSpan);
        showIdPreview(zone, file);
      }
    }

    closeLiveCamera();
  }

  if (closeCameraModalBtn) closeCameraModalBtn.addEventListener('click', closeLiveCamera);
  if (switchCameraBtn) switchCameraBtn.addEventListener('click', toggleCameraFacing);
  if (cameraCancelBtn) cameraCancelBtn.addEventListener('click', closeLiveCamera);
  if (cameraCaptureBtn) cameraCaptureBtn.addEventListener('click', captureCameraSnapshot);

  // File Upload Drag and Drop Interactivity
  const dragZones = document.querySelectorAll('.drag-zone');

  dragZones.forEach(zone => {
    const fileInput = zone.querySelector('input[type="file"]');
    const fileNameSpan = zone.querySelector('.file-name');

    // Trigger file select click when zone is clicked
    zone.addEventListener('click', (e) => {
      if (e.target.closest('.id-preview') || e.target.closest('button')) return;
      fileInput.removeAttribute('capture');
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

    // Also listen for dedicated camera input changes in this zone
    const cameraInput = zone.querySelector('input[id$="_camera"]');
    if (cameraInput) {
      cameraInput.addEventListener('change', (e) => {
        const files = e.target.files;
        if (files && files.length > 0) {
          try {
            const dt = new DataTransfer();
            dt.items.add(files[0]);
            fileInput.files = dt.files;
          } catch (_) {}
          updateFileNameDisplay(files[0].name, fileNameSpan);
          showIdPreview(zone, files[0]);
        }
      });
    }

    // Handle remove button click
    const removeBtn = zone.querySelector('.remove-id-btn');
    if (removeBtn) {
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.value = '';
        if (cameraInput) cameraInput.value = '';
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
      const idFront = document.getElementById('id_front')?.files?.[0] || document.getElementById('id_front_camera')?.files?.[0];
      const idBack = document.getElementById('id_back')?.files?.[0] || document.getElementById('id_back_camera')?.files?.[0];
      const password = passwordInput.value;

      // Highlight drag zones if ID photos are missing
      const frontZone = document.getElementById('id_front')?.closest('.drag-zone');
      const backZone = document.getElementById('id_back')?.closest('.drag-zone');

      if (!idFront && frontZone) {
        frontZone.classList.add('border-rose-400', 'bg-rose-50/40');
      } else if (frontZone) {
        frontZone.classList.remove('border-rose-400', 'bg-rose-50/40');
      }

      if (!idBack && backZone) {
        backZone.classList.add('border-rose-400', 'bg-rose-50/40');
      } else if (backZone) {
        backZone.classList.remove('border-rose-400', 'bg-rose-50/40');
      }

      // Enumerate missing required fields explicitly for the user
      const missingFields = [];
      if (!givenName) missingFields.push('First Name');
      if (!lastName) missingFields.push('Last Name');
      if (!sex) missingFields.push('Sex');
      if (!phoneNumber) missingFields.push('Phone Number');
      if (!email) missingFields.push('Email Address');
      if (!street) missingFields.push('Street Name');
      if (!barangay) missingFields.push('Barangay');
      if (!idFront) missingFields.push('Upload ID (Front Side)');
      if (!idBack) missingFields.push('Upload ID (Back Side)');
      if (!password) missingFields.push('Password');

      if (missingFields.length > 0) {
        const fieldList = missingFields.join(', ');
        showToast('warning', 'Missing Required Details', `Please provide the following required details: ${fieldList}.`, 7000);
        return;
      }

      // Validate names: Unicode letters, spaces, hyphens, apostrophes (and dot for First Name)
      const namePattern = /[^\p{L}\s\-']/u;
      const firstNamePattern = /[^\p{L}\s\-'.]/u;
      const invalidNameFields = [];
      if (firstNamePattern.test(givenName)) invalidNameFields.push('First Name');
      if (namePattern.test(lastName)) invalidNameFields.push('Last Name');
      if (middleName && namePattern.test(middleName)) invalidNameFields.push('Middle Name');
      if (invalidNameFields.length > 0) {
        showToast('warning', 'Invalid Characters in Name', `${invalidNameFields.join(', ')} can only contain letters, spaces, hyphens, and apostrophes (plus dot for First Name).`);
        return;
      }

      // Validate address fields: Unicode letters, digits, spaces only (no special characters)
      const addressPattern = /[^\p{L}\p{N}\s]/u;
      const invalidAddressFields = [];
      if (houseNumber && addressPattern.test(houseNumber)) invalidAddressFields.push('House / Lot / Unit #');
      if (addressPattern.test(street)) invalidAddressFields.push('Street Name');
      if (invalidAddressFields.length > 0) {
        showToast('warning', 'Invalid Characters in Address', `${invalidAddressFields.join(', ')} can only contain letters, numbers, and spaces.`);
        return;
      }

      if (phoneNumber.length !== 11) {
        showToast('warning', 'Invalid Phone Number', 'Phone number must be exactly 11 digits (e.g. 09123456789).');
        return;
      }

      if (!phoneNumber.startsWith('09')) {
        showToast('warning', 'Invalid Phone Number', 'Phone number must start with 09 (e.g. 09123456789).');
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
        if (window.SmartRefresh) {
          window.SmartRefresh.notify('verifications', { action: 'register' });
          window.SmartRefresh.notify('users', { action: 'register' });
        }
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
