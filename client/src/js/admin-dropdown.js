/**
 * imPAWnd Admin — Custom Floating Dropdown System
 * client/src/js/admin-dropdown.js
 *
 * Automatically transforms <select> elements on Admin pages into modern,
 * accessible floating dropdown cards matching the imPAWnd design specifications.
 */

(function () {
  'use strict';

  // Keep track of initialized select elements
  const initializedSelects = new WeakSet();

  function createCustomDropdown(selectEl) {
    if (!selectEl || initializedSelects.has(selectEl)) return;
    if (selectEl.dataset.customDropdown === 'disabled') return;

    // Check if already replaced or inside our container
    if (selectEl.closest('.custom-dropdown-container')) return;

    initializedSelects.add(selectEl);

    // Create wrapper container
    const container = document.createElement('div');
    container.className = 'custom-dropdown-container relative inline-block';
    
    // Copy width/flex classes if present
    if (selectEl.classList.contains('w-full') || selectEl.parentElement?.classList.contains('w-full')) {
      container.classList.add('w-full');
    }

    // Insert container before select, then move select into container
    selectEl.parentNode.insertBefore(container, selectEl);
    container.appendChild(selectEl);

    // Hide original select visually but keep in DOM for forms/events
    selectEl.style.display = 'none';
    selectEl.setAttribute('aria-hidden', 'true');
    selectEl.tabIndex = -1;

    // Create trigger button
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'custom-dropdown-btn w-full bg-white hover:bg-slate-50/90 border border-slate-200 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-800 flex items-center justify-between gap-2 shadow-2xs transition-all cursor-pointer outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20';
    
    const labelSpan = document.createElement('span');
    labelSpan.className = 'custom-dropdown-label truncate text-left';

    const chevronSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevronSvg.setAttribute('class', 'custom-dropdown-chevron w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200');
    chevronSvg.setAttribute('fill', 'none');
    chevronSvg.setAttribute('viewBox', '0 0 24 24');
    chevronSvg.setAttribute('stroke', 'currentColor');
    chevronSvg.setAttribute('stroke-width', '2.5');
    
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', 'M19 9l-7 7-7-7');
    chevronSvg.appendChild(path);

    btn.appendChild(labelSpan);
    btn.appendChild(chevronSvg);
    container.appendChild(btn);

    // Create floating menu
    const menu = document.createElement('div');
    menu.className = 'custom-dropdown-menu hidden absolute top-[calc(100%+6px)] left-0 min-w-full w-max max-w-xs bg-white rounded-2xl border border-slate-200/90 shadow-xl p-1.5 z-50 space-y-0.5 transform opacity-0 scale-95 transition-all duration-150 max-h-60 overflow-y-auto';
    container.appendChild(menu);

    function renderOptions() {
      menu.innerHTML = '';
      const selectedIndex = selectEl.selectedIndex >= 0 ? selectEl.selectedIndex : 0;
      const selectedOption = selectEl.options[selectedIndex];
      labelSpan.textContent = selectedOption ? selectedOption.textContent : 'Select...';

      if (selectEl.disabled) {
        btn.disabled = true;
        btn.classList.add('opacity-60', 'cursor-not-allowed', 'bg-slate-100');
        btn.classList.remove('cursor-pointer', 'hover:bg-slate-50/90');
      } else {
        btn.disabled = false;
        btn.classList.remove('opacity-60', 'cursor-not-allowed', 'bg-slate-100');
        btn.classList.add('cursor-pointer', 'hover:bg-slate-50/90');
      }

      Array.from(selectEl.options).forEach((opt, idx) => {
        const isSelected = idx === selectedIndex;
        const item = document.createElement('div');
        item.className = `custom-dropdown-opt px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-between gap-3 transition-colors cursor-pointer ${
          isSelected 
            ? 'bg-blue-50/90 text-blue-700' 
            : 'text-slate-800 hover:bg-slate-50 hover:text-slate-900'
        }`;
        item.dataset.value = opt.value;
        item.dataset.index = idx;

        const textSpan = document.createElement('span');
        textSpan.className = 'truncate';
        textSpan.textContent = opt.textContent;
        item.appendChild(textSpan);

        if (isSelected) {
          const checkSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          checkSvg.setAttribute('class', 'w-4 h-4 text-blue-600 shrink-0');
          checkSvg.setAttribute('fill', 'none');
          checkSvg.setAttribute('viewBox', '0 0 24 24');
          checkSvg.setAttribute('stroke', 'currentColor');
          checkSvg.setAttribute('stroke-width', '2.5');

          const checkPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          checkPath.setAttribute('stroke-linecap', 'round');
          checkPath.setAttribute('stroke-linejoin', 'round');
          checkPath.setAttribute('d', 'M5 13l4 4L19 7');
          checkSvg.appendChild(checkPath);
          item.appendChild(checkSvg);
        }

        item.addEventListener('click', (e) => {
          e.stopPropagation();
          if (selectEl.selectedIndex !== idx) {
            selectEl.selectedIndex = idx;
            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
            if (typeof selectEl.onchange === 'function') {
              selectEl.onchange(new Event('change'));
            }
          }
          closeMenu();
          renderOptions();
        });

        menu.appendChild(item);
      });
    }

    function openMenu() {
      if (selectEl.disabled) return;

      // Close all other open dropdowns first
      document.querySelectorAll('.custom-dropdown-menu:not(.hidden)').forEach(m => {
        if (m !== menu) {
          m.classList.add('hidden', 'opacity-0', 'scale-95');
          m.previousElementSibling?.querySelector('.custom-dropdown-chevron')?.classList.remove('rotate-180');
        }
      });

      renderOptions();
      menu.classList.remove('hidden');

      // Adjust alignment dynamically to avoid offscreen clipping on the right
      const rect = container.getBoundingClientRect();
      const menuWidth = menu.offsetWidth || 160; // fallback width estimation
      const isCloseToRightEdge = (window.innerWidth - rect.left) < menuWidth + 20;

      if (isCloseToRightEdge || selectEl.dataset.dropdownAlign === 'right') {
        menu.classList.remove('left-0');
        menu.classList.add('right-0');
      } else {
        menu.classList.remove('right-0');
        menu.classList.add('left-0');
      }

      // Trigger animation
      requestAnimationFrame(() => {
        menu.classList.remove('opacity-0', 'scale-95');
        menu.classList.add('opacity-100', 'scale-100');
        chevronSvg.classList.add('rotate-180');
      });
    }

    function closeMenu() {
      menu.classList.remove('opacity-100', 'scale-100');
      menu.classList.add('opacity-0', 'scale-95');
      chevronSvg.classList.remove('rotate-180');
      setTimeout(() => {
        if (menu.classList.contains('opacity-0')) {
          menu.classList.add('hidden');
        }
      }, 150);
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (menu.classList.contains('hidden')) {
        openMenu();
      } else {
        closeMenu();
      }
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
      if (!container.contains(e.target)) {
        closeMenu();
      }
    });

    // Close on ESC
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeMenu();
      }
    });

    // Listen for external changes to select
    selectEl.addEventListener('change', () => {
      renderOptions();
    });

    // Listen for form reset to update custom dropdown label/options
    if (selectEl.form) {
      selectEl.form.addEventListener('reset', () => {
        setTimeout(() => {
          renderOptions();
        }, 0);
      });
    }

    // Observe option changes dynamically (e.g. year dropdown populated by JS)
    const observer = new MutationObserver(() => {
      renderOptions();
    });
    observer.observe(selectEl, { childList: true, subtree: true, attributes: true });

    // Initial render
    renderOptions();
  }

  function initAllDropdowns() {
    const selects = document.querySelectorAll('select:not([data-custom-dropdown="disabled"])');
    selects.forEach(select => {
      // Don't convert hidden print dialogs or invisible selects
      if (select.id === 'pageSizeSelect') return;
      createCustomDropdown(select);
    });
  }

  // Run on DOMContentLoaded and on dynamic calls
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllDropdowns);
  } else {
    initAllDropdowns();
  }

  // Expose global init function
  window.initAdminDropdowns = initAllDropdowns;
  window.createCustomDropdown = createCustomDropdown;
})();
