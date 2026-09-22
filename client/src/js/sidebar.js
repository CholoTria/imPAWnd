/**
 * Collapsible sidebar — persists state in localStorage.
 * Works with #app-sidebar or #sidebar + #sidebar-toggle.
 */
(function () {
  const STORAGE_KEY = 'impawnd_sidebar_collapsed';

  function getSidebar() {
    return document.getElementById('app-sidebar') || document.getElementById('sidebar');
  }

  function setCollapsed(sidebar, collapsed) {
    sidebar.classList.toggle('sidebar-collapsed', collapsed);
    const toggle = document.getElementById('sidebar-toggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
    }
    localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
  }

  function initSidebar() {
    const sidebar = getSidebar();
    const toggle = document.getElementById('sidebar-toggle');
    if (!sidebar || !toggle) return;

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === '1') setCollapsed(sidebar, true);

    toggle.addEventListener('click', () => {
      setCollapsed(sidebar, !sidebar.classList.contains('sidebar-collapsed'));
    });
  }

  // ─── Sidebar Unread Notification Badge System ─────────────────────
  async function updateSidebarNotifBadge() {
    const notifLinks = document.querySelectorAll('a[href*="notifications.html"]');
    if (!notifLinks || notifLinks.length === 0) return;

    const token = localStorage.getItem('access_token') || sessionStorage.getItem('access_token');
    if (!token) return;

    let userRole = '';
    try {
      const user = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || '{}');
      userRole = (user.role || '').toLowerCase();
    } catch (_) {}

    const isCaretaker = userRole.includes('caretaker') || window.location.pathname.includes('/pound/');
    const isAdmin = (userRole.includes('admin') || window.location.pathname.includes('/admin/')) && !isCaretaker;
    const endpoint = isAdmin ? '/api/notifications/admin' : '/api/notifications/resident';

    try {
      const res = await fetch(endpoint, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      if (!res.ok) return;

      const data = await res.json();
      let unreadCount = 0;

      if (isAdmin && data.unreadCounts) {
        unreadCount = (data.unreadCounts.accounts || 0) + (data.unreadCounts.incidents || 0) + (data.unreadCounts.pound || 0);
      } else if (data.unreadCounts && typeof data.unreadCounts.all === 'number') {
        unreadCount = data.unreadCounts.all;
      } else if (Array.isArray(data.notifications)) {
        unreadCount = data.notifications.filter(n => n.unread).length;
      }

      notifLinks.forEach(link => {
        // Remove redundant static HTML badges
        link.querySelectorAll('.nav-notif-badge').forEach(el => el.remove());

        if (!link.classList.contains('relative')) {
          link.classList.add('relative');
        }

        let container = link.querySelector('.sidebar-notif-container');
        if (!container) {
          container = document.createElement('div');
          container.className = 'sidebar-notif-container ml-auto flex items-center gap-1.5 shrink-0 pointer-events-none';
          link.appendChild(container);
        }

        // Remove legacy dot element to prevent doubled red circles
        const oldDot = container.querySelector('.sidebar-notif-dot');
        if (oldDot) oldDot.remove();

        let badge = container.querySelector('.sidebar-notif-badge');
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'sidebar-notif-badge px-2 py-0.5 text-[11px] font-black text-white bg-rose-600 rounded-full shadow-xs transition-all flex items-center justify-center min-w-[20px] shrink-0';
          container.appendChild(badge);
        }

        if (unreadCount > 0) {
          const countText = unreadCount > 99 ? '99+' : String(unreadCount);
          badge.textContent = countText;
          container.style.display = 'flex';
          badge.style.display = 'inline-flex';
        } else {
          container.style.display = 'none';
        }
      });
    } catch (err) {
      console.warn('[updateSidebarNotifBadge] Warning:', err.message);
    }
  }

  // ─── Sidebar Admin User Profile Population ────────────────────────
  function populateSidebarUserProfile() {
    const nameEl = document.getElementById('admin-name');
    const roleEl = document.getElementById('admin-role');
    if (!nameEl && !roleEl) return;

    try {
      const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
      if (!raw) return;
      const user = JSON.parse(raw);

      let fullName = user.name || user.full_name || '';
      if (!fullName) {
        const parts = [user.given_name, user.middle_name, user.last_name].filter(Boolean);
        fullName = parts.join(' ');
      }

      if (nameEl && fullName) {
        nameEl.textContent = fullName;
      }
      if (roleEl && user.role) {
        const r = String(user.role).toLowerCase();
        roleEl.textContent = (r === 'administrator' || r === 'admin') ? 'Admin' : user.role;
      }
    } catch (err) {
      console.warn('[populateSidebarUserProfile] Warning:', err.message);
    }
  }

  // Export globally for cross-script invocation
  window.updateSidebarNotifBadge = updateSidebarNotifBadge;
  window.populateSidebarUserProfile = populateSidebarUserProfile;

  function initNotifBadgeSync() {
    initSidebar();
    populateSidebarUserProfile();
    updateSidebarNotifBadge();

    // Auto-poll every 3 seconds for instant background tab updates
    setInterval(updateSidebarNotifBadge, 3000);

    // Auto-update when tab gains focus or visibility
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        populateSidebarUserProfile();
        updateSidebarNotifBadge();
      }
    });

    // Auto-update on cross-tab storage changes
    window.addEventListener('storage', (e) => {
      if (!e.key || e.key === 'impawnd_notif_trigger' || e.key === 'access_token' || e.key === 'user') {
        populateSidebarUserProfile();
        updateSidebarNotifBadge();
      }
    });

    // Auto-update via SmartRefresh if active
    if (window.SmartRefresh && typeof window.SmartRefresh.on === 'function') {
      window.SmartRefresh.on('notifications', updateSidebarNotifBadge);
      window.SmartRefresh.on('resident_notifications', updateSidebarNotifBadge);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNotifBadgeSync);
  } else {
    initNotifBadgeSync();
  }
})();

