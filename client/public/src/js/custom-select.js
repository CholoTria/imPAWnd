/**
 * imPAWnd Custom Select Dropdown Component
 * Replaces native <select> elements with accessible, beautiful custom dropdown components.
 * Features smart direction positioning (Up/Down) to prevent viewport/container clipping.
 */

(function () {
  'use strict';

  let activeMenu = null;
  let activeTrigger = null;

  function initCustomSelect(selectEl) {
    if (!selectEl || selectEl.dataset.customSelectInit) return;
    selectEl.dataset.customSelectInit = 'true';

    // Hide native select visually but keep it accessible for form validation
    selectEl.classList.add('sr-only');
    selectEl.tabIndex = -1;

    // Create wrapper container
    const wrapper = document.createElement('div');
    wrapper.className = 'custom-select-wrapper relative inline-block w-full';
    
    if (selectEl.dataset.wrapperClass) {
      wrapper.className += ' ' + selectEl.dataset.wrapperClass;
    }

    selectEl.parentNode.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);

    // Create Trigger Button
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-select-trigger w-full bg-slate-50 hover:bg-slate-100/90 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold text-slate-800 flex items-center justify-between transition-all cursor-pointer shadow-2xs focus:outline-none focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-500/10';
    
    const labelSpan = document.createElement('span');
    labelSpan.className = 'custom-select-label truncate font-semibold text-left';
    
    const chevronSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevronSvg.setAttribute('class', 'chevron-icon h-4 w-4 text-slate-400 shrink-0 ml-2 transition-transform duration-200');
    chevronSvg.setAttribute('fill', 'none');
    chevronSvg.setAttribute('viewBox', '0 0 24 24');
    chevronSvg.setAttribute('stroke', 'currentColor');
    chevronSvg.setAttribute('stroke-width', '2');
    chevronSvg.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>';

    trigger.appendChild(labelSpan);
    trigger.appendChild(chevronSvg);
    wrapper.appendChild(trigger);

    // Create Opened Options Menu Card
    const menu = document.createElement('div');
    menu.className = 'custom-select-menu hidden absolute left-0 w-full min-w-[200px] overflow-y-auto bg-white/98 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-2xl z-[9999] p-1.5 space-y-1 transform opacity-0 scale-95 transition-all duration-200';
    menu.style.maxHeight = '240px';
    menu.style.overscrollBehavior = 'contain';
    wrapper.appendChild(menu);

    function updateOptionsList() {
      menu.innerHTML = '';
      const options = Array.from(selectEl.options);
      
      options.forEach(opt => {
        if (opt.hidden || opt.disabled && !opt.value) return;

        const item = document.createElement('div');
        item.className = 'custom-select-option px-4 py-3 sm:py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer flex items-center justify-between group';
        item.dataset.value = opt.value;

        const textSpan = document.createElement('span');
        textSpan.className = 'truncate';
        textSpan.textContent = opt.textContent;
        item.appendChild(textSpan);

        if (selectEl.value === opt.value) {
          item.classList.add('bg-blue-50', 'text-blue-700', 'font-extrabold');
          const checkSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          checkSvg.setAttribute('class', 'h-4 w-4 text-blue-600 ml-2 shrink-0');
          checkSvg.setAttribute('fill', 'none');
          checkSvg.setAttribute('viewBox', '0 0 24 24');
          checkSvg.setAttribute('stroke', 'currentColor');
          checkSvg.setAttribute('stroke-width', '2.5');
          checkSvg.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>';
          item.appendChild(checkSvg);
        }

        item.addEventListener('click', (e) => {
          e.stopPropagation();
          selectEl.value = opt.value;
          selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          closeMenu();
        });

        menu.appendChild(item);
      });
    }

    function syncTriggerText() {
      const selectedOpt = selectEl.options[selectEl.selectedIndex];
      if (selectedOpt) {
        labelSpan.textContent = selectedOpt.textContent;
        if (!selectedOpt.value || selectedOpt.disabled) {
          labelSpan.classList.add('text-slate-400', 'font-medium');
          labelSpan.classList.remove('text-slate-800', 'font-extrabold');
        } else {
          labelSpan.classList.remove('text-slate-400', 'font-medium');
          labelSpan.classList.add('text-slate-800', 'font-extrabold');
        }
      }
      updateOptionsList();
    }

    function positionMenu() {
      const triggerRect = trigger.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const spaceBelow = viewportHeight - triggerRect.bottom - 16;
      const spaceAbove = triggerRect.top - 16;

      const openUpwards = spaceBelow < 210 && spaceAbove > spaceBelow;

      if (openUpwards) {
        menu.style.top = 'auto';
        menu.style.bottom = '100%';
        menu.style.marginTop = '0px';
        menu.style.marginBottom = '6px';
        menu.style.maxHeight = Math.min(220, Math.max(120, spaceAbove)) + 'px';
      } else {
        menu.style.bottom = 'auto';
        menu.style.top = '100%';
        menu.style.marginBottom = '0px';
        menu.style.marginTop = '6px';
        menu.style.maxHeight = Math.min(220, Math.max(120, spaceBelow)) + 'px';
      }
    }

    function openMenu() {
      if (activeMenu && activeMenu !== menu) {
        closeActiveMenu();
      }

      // Smooth scroll field into view if inside a scroll container
      if (typeof wrapper.scrollIntoView === 'function') {
        wrapper.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }

      updateOptionsList();
      positionMenu();

      menu.classList.remove('hidden');
      requestAnimationFrame(() => {
        menu.classList.remove('opacity-0', 'scale-95');
        chevronSvg.classList.add('rotate-180');
      });

      activeMenu = menu;
      activeTrigger = trigger;
      trigger.focus();
    }

    function closeMenu() {
      menu.classList.add('opacity-0', 'scale-95');
      chevronSvg.classList.remove('rotate-180');
      setTimeout(() => {
        menu.classList.add('hidden');
      }, 150);
      if (activeMenu === menu) {
        activeMenu = null;
        activeTrigger = null;
      }
    }

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      if (menu.classList.contains('hidden')) {
        openMenu();
      } else {
        closeMenu();
      }
    });

    selectEl.addEventListener('change', syncTriggerText);
    syncTriggerText();

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeMenu();
      } else if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (menu.classList.contains('hidden')) openMenu();
      }
    });
  }

  function closeActiveMenu() {
    if (activeMenu) {
      activeMenu.classList.add('opacity-0', 'scale-95');
      if (activeTrigger) {
        const icon = activeTrigger.querySelector('.chevron-icon');
        if (icon) icon.classList.remove('rotate-180');
      }
      const m = activeMenu;
      setTimeout(() => m.classList.add('hidden'), 150);
      activeMenu = null;
      activeTrigger = null;
    }
  }

  document.addEventListener('click', (e) => {
    if (activeMenu && !activeMenu.contains(e.target) && !activeTrigger.contains(e.target)) {
      closeActiveMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeMenu) {
      closeActiveMenu();
    }
  });

  window.addEventListener('resize', () => {
    if (activeMenu) closeActiveMenu();
  });

  function initAllCustomSelects() {
    const selects = document.querySelectorAll('select[data-custom-select], select.custom-select');
    selects.forEach(initCustomSelect);
  }

  window.imPAWndCustomSelect = {
    init: initCustomSelect,
    initAll: initAllCustomSelects
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllCustomSelects);
  } else {
    initAllCustomSelects();
  }
})();
