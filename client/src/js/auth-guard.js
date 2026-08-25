/**
 * imPAWnd Centralized Auth Guard & Token Verification
 * Handles session storage validation and role-based access control (RBAC) across all pages.
 */
(function () {
  'use strict';

  // Helper to retrieve access token from sessionStorage or localStorage
  function getToken() {
    return sessionStorage.getItem('access_token') || localStorage.getItem('access_token') || null;
  }

  // Helper to retrieve user profile from sessionStorage or localStorage
  function getStoredUser() {
    try {
      const raw = sessionStorage.getItem('user') || localStorage.getItem('user');
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  // Clear all auth tokens and stored state
  function clearAuthSession() {
    try {
      sessionStorage.removeItem('access_token');
      sessionStorage.removeItem('refresh_token');
      sessionStorage.removeItem('user');
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user');
    } catch (_) { }
  }

  // Canonical Database Roles: "Admin", "Dog Catcher", "Caretaker", "Resident"
  function normalizeRole(role) {
    const r = (role || '').toLowerCase().trim().replace(/_/g, ' ');
    if (r === 'admin' || r === 'staff' || r === 'administrator' || r === 'super admin') return 'admin';
    if (r === 'dog catcher' || r === 'catcher') return 'catcher';
    if (r === 'caretaker' || r.includes('caretaker')) return 'caretaker';
    return 'resident'; // Default for "Resident"
  }

  // Redirect user to appropriate dashboard or login page based on role
  function redirectForRole(role) {
    const norm = normalizeRole(role);
    if (norm === 'admin') {
      window.location.href = '/admin/report-management.html';
    } else if (norm === 'catcher') {
      window.location.href = '/dashboard/catcher-dashboard.html';
    } else if (norm === 'caretaker') {
      window.location.href = '/dashboard/caretaker-dashboard.html';
    } else {
      window.location.href = '/dashboard/user-dashboard.html';
    }
  }

  // Synchronous Guard Check on Page Init
  function enforceAuthGuard() {
    const currentPath = window.location.pathname.toLowerCase();

    // Do not run guard on public auth pages
    if (currentPath.endsWith('/login.html') || currentPath.endsWith('/register.html') || currentPath.endsWith('/index.html') || currentPath === '/') {
      return false;
    }

    const token = getToken();
    const user = getStoredUser();

    // If no token or user profile found, redirect to login
    if (!token || !user) {
      console.warn('[AuthGuard] No valid session token found. Redirecting to login.');
      clearAuthSession();
      window.location.href = '/login.html';
      return false;
    }

    const normRole = normalizeRole(user.role);

    // 1. Notifications Page (Accessible by all authenticated roles)
    if (currentPath.includes('notifications.html')) {
      return true;
    }

    // 2. Admin Area Protection (/admin/*)
    if (currentPath.includes('/admin/')) {
      if (currentPath.includes('pound-monitoring.html') || currentPath.includes('notifications.html')) {
        if (normRole !== 'admin' && normRole !== 'caretaker') {
          console.warn('[AuthGuard] Unauthorized access to Admin Pound/Notif by role:', user.role);
          redirectForRole(user.role);
          return false;
        }
      } else {
        if (normRole !== 'admin') {
          console.warn('[AuthGuard] Unauthorized access to Admin section by role:', user.role);
          redirectForRole(user.role);
          return false;
        }
      }
      return true;
    }

    // 3. Dog Catcher Dashboard & Profile Protection
    if (currentPath.includes('catcher-dashboard.html') || currentPath.includes('catcher-profile.html')) {
      if (normRole !== 'catcher' && normRole !== 'admin') {
        console.warn('[AuthGuard] Unauthorized access to Catcher area by role:', user.role);
        redirectForRole(user.role);
        return false;
      }
      return true;
    }

    // 4. Caretaker Dashboard, Profile & Pound Monitoring Protection
    if (currentPath.includes('caretaker-dashboard.html') || currentPath.includes('caretaker-profile.html') || currentPath.includes('pound-monitoring.html')) {
      if (normRole !== 'caretaker' && normRole !== 'admin') {
        console.warn('[AuthGuard] Unauthorized access to Caretaker area by role:', user.role);
        redirectForRole(user.role);
        return false;
      }
      return true;
    }

    // 5. Resident User Dashboard, Reports & Gallery Protection
    if (currentPath.includes('user-dashboard.html') || currentPath.includes('report-animal.html') || currentPath.includes('my-reports.html') || currentPath.includes('pound/index.html')) {
      if (normRole !== 'resident' && normRole !== 'admin') {
        console.warn('[AuthGuard] Unauthorized access to Resident area by role:', user.role);
        redirectForRole(user.role);
        return false;
      }
      return true;
    }

    return true;
  }

  // Run synchronous guard check immediately
  enforceAuthGuard();

  // Expose global auth helpers
  window.imPAWndAuth = {
    getToken,
    getUser: getStoredUser,
    clearAuthSession,
    redirectForRole,
    enforceAuthGuard
  };
})();
