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

    const isAdmin = userRole.includes('admin') || window.location.pathname.includes('/admin/');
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
      } else if (Array.isArray(data.notifications)) {
        unreadCount = data.notifications.filter(n => n.unread).length;
      }

      notifLinks.forEach(link => {
        if (!link.classList.contains('relative')) {
          link.classList.add('relative');
        }

        let badge = link.querySelector('.sidebar-notif-badge');
        let dot = link.querySelector('.sidebar-notif-dot');

        if (unreadCount > 0) {
          const countText = unreadCount > 99 ? '99+' : String(unreadCount);

          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'sidebar-notif-badge ml-auto px-2 py-0.5 text-[11px] font-black text-white bg-rose-600 rounded-full shadow-xs transition-all flex items-center justify-center min-w-[20px] shrink-0';
            link.appendChild(badge);
          }
          badge.textContent = countText;
          badge.style.display = '';

          // Small red dot for collapsed sidebar mode
          if (!dot) {
            dot = document.createElement('span');
            dot.className = 'sidebar-notif-dot w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse absolute top-2 right-2 border-2 border-slate-900';
            link.appendChild(dot);
          }
          dot.style.display = '';
        } else {
          if (badge) badge.style.display = 'none';
          if (dot) dot.style.display = 'none';
        }
      });
    } catch (err) {
      console.warn('[updateSidebarNotifBadge] Warning:', err.message);
    }
  }

  function initNotifBadgeSync() {
    initSidebar();
    updateSidebarNotifBadge();
    setInterval(updateSidebarNotifBadge, 5000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) updateSidebarNotifBadge();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNotifBadgeSync);
  } else {
    initNotifBadgeSync();
  }
})();

