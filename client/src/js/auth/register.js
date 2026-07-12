// register.js - Client side logic for Registration Page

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

  // Restrict phone number to digits only
  const phoneInput = document.getElementById('phone_number');
  if (phoneInput) {
    phoneInput.addEventListener('input', (e) => {
      // Remove any non-digits
      e.target.value = e.target.value.replace(/\D/g, '');
    });
  }

  // File Upload Drag and Drop Interactivity
  const dragZones = document.querySelectorAll('.drag-zone');

  dragZones.forEach(zone => {
    const fileInput = zone.querySelector('input[type="file"]');
    const fileNameSpan = zone.querySelector('.file-name');

    // Trigger file select click when zone is clicked
    zone.addEventListener('click', () => {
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
      }
    });

    // Handle standard file selection
    fileInput.addEventListener('change', (e) => {
      const files = e.target.files;
      if (files.length > 0) {
        updateFileNameDisplay(files[0].name, fileNameSpan);
      } else {
        fileNameSpan.textContent = 'No file chosen';
        fileNameSpan.classList.add('text-slate-400');
        fileNameSpan.classList.remove('text-blue-600', 'font-semibold');
      }
    });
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
        alert('Please fill in all fields and upload both ID front and back photos.');
        return;
      }

      if (phoneNumber.length !== 11) {
        alert('Phone number must be exactly 11 digits (e.g. 09123456789).');
        return;
      }

      if (password.length < 8) {
        alert('Password must be at least 8 characters long.');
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

        alert('Account created successfully! Redirecting you to log in.');
        window.location.href = 'login.html';

      } catch (err) {
        console.error('Registration error:', err);
        alert(err.message || 'An unexpected error occurred. Please try again.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnText;
        }
      }
    });
  }
});
