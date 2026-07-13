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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSidebar);
  } else {
    initSidebar();
  }
})();
