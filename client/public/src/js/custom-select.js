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
    selectEl.style.position = 'absolute';
    selectEl.style.width = '1px';
    selectEl.style.height = '1px';
    selectEl.style.padding = '0';
    selectEl.style.margin = '-1px';
    selectEl.style.overflow = 'hidden';
    selectEl.style.clip = 'rect(0, 0, 0, 0)';
    selectEl.style.whiteSpace = 'nowrap';
    selectEl.style.border = '0';
    selectEl.style.opacity = '0';
    selectEl.style.pointerEvents = 'none';
    selectEl.tabIndex = -1;

    // Create wrapper container
    const wrapper = document.createElement('div');
    wrapper.className = 'custom-select-wrapper relative inline-block w-full';
    
    if (selectEl.dataset.wrapperClass) {
      wrapper.className += ' ' + selectEl.dataset.wrapperClass;
    }

    selectEl.parentNode.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);

    // Helper to get contextual SVG icons for options
    function getOptionIcon(text, value) {
      const val = (value || text || '').toLowerCase();
      if (val.includes('passport')) {
        return `<span class="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
        </span>`;
      }
      if (val.includes('national') || val.includes('philsys')) {
        return `<span class="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0"/></svg>
        </span>`;
      }
      if (val.includes('driver')) {
        return `<span class="w-6 h-6 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"/><path stroke-linecap="round" stroke-linejoin="round" d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0"/></svg>
        </span>`;
      }
      if (val.includes('postal')) {
        return `<span class="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
        </span>`;
      }
      if (val.includes('senior')) {
        return `<span class="w-6 h-6 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
        </span>`;
      }
      if (val.includes('voter')) {
        return `<span class="w-6 h-6 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
        </span>`;
      }
      if (val.includes('barangay')) {
        return `<span class="w-6 h-6 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>
        </span>`;
      }
      if (val.includes('school')) {
        return `<span class="w-6 h-6 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14zm-4 6v-7.5l4-2.222"/></svg>
        </span>`;
      }
      if (val.includes('philhealth')) {
        return `<span class="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/></svg>
        </span>`;
      }
      if (val === 'male' || val === 'female') {
        return `<span class="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
        </span>`;
      }
      if (!val || val === 'all' || val === 'default' || (text && text.toLowerCase().includes('all'))) {
        return '';
      }
      return `<span class="w-6 h-6 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
        <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0"/></svg>
      </span>`;
    }

    // Create Trigger Button
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-select-trigger w-full bg-white hover:bg-slate-50 border border-slate-200 hover:border-blue-400 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 flex items-center justify-between transition-all cursor-pointer shadow-2xs focus:outline-none focus:border-blue-600 focus:bg-white focus:ring-4 focus:ring-blue-500/10';
    
    const triggerContentWrap = document.createElement('div');
    triggerContentWrap.className = 'flex items-center gap-1.5 min-w-0';

    const triggerIconSpan = document.createElement('span');
    triggerIconSpan.className = 'trigger-icon-wrap shrink-0';

    const labelSpan = document.createElement('span');
    labelSpan.className = 'custom-select-label whitespace-nowrap font-bold text-xs text-left text-slate-700';
    
    triggerContentWrap.appendChild(triggerIconSpan);
    triggerContentWrap.appendChild(labelSpan);

    const chevronSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevronSvg.setAttribute('class', 'chevron-icon h-4 w-4 text-slate-400 shrink-0 ml-1 transition-transform duration-200');
    chevronSvg.setAttribute('fill', 'none');
    chevronSvg.setAttribute('viewBox', '0 0 24 24');
    chevronSvg.setAttribute('stroke', 'currentColor');
    chevronSvg.setAttribute('stroke-width', '2');
    chevronSvg.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>';

    trigger.appendChild(triggerContentWrap);
    trigger.appendChild(chevronSvg);
    wrapper.appendChild(trigger);

    // Create Opened Options Menu Card
    const menu = document.createElement('div');
    menu.className = 'custom-select-menu hidden absolute left-0 w-max min-w-full max-w-[calc(100vw-1.5rem)] overflow-y-auto bg-white/98 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-2xl z-[9999] p-1.5 space-y-0.5 transform opacity-0 scale-95 transition-all duration-200';
    menu.style.maxHeight = '260px';
    menu.style.overscrollBehavior = 'contain';
    wrapper.appendChild(menu);

    function updateOptionsList() {
      menu.innerHTML = '';
      const options = Array.from(selectEl.options);
      
      options.forEach(opt => {
        if (opt.hidden || opt.disabled && !opt.value) return;

        const item = document.createElement('div');
        item.className = 'custom-select-option px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:bg-blue-50/90 hover:text-blue-700 transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 group';
        item.dataset.value = opt.value;

        const leftWrap = document.createElement('div');
        leftWrap.className = 'flex items-center gap-2 shrink-0';

        const iconHtml = getOptionIcon(opt.textContent, opt.value);
        leftWrap.innerHTML = iconHtml;

        const textSpan = document.createElement('span');
        textSpan.className = 'whitespace-nowrap font-medium text-slate-800 group-hover:text-blue-700 transition-colors';
        textSpan.textContent = opt.textContent;
        leftWrap.appendChild(textSpan);

        item.appendChild(leftWrap);

        if (selectEl.value === opt.value) {
          item.classList.add('bg-blue-50/80', 'text-blue-700', 'font-extrabold');
          textSpan.classList.add('font-bold', 'text-blue-700');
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
        const iconHtml = getOptionIcon(selectedOpt.textContent, selectedOpt.value);
        if (!selectedOpt.value || selectedOpt.disabled) {
          labelSpan.classList.add('text-slate-400', 'font-medium');
          labelSpan.classList.remove('text-slate-800', 'font-extrabold');
        } else {
          labelSpan.classList.remove('text-slate-400', 'font-medium');
          labelSpan.classList.add('text-slate-800', 'font-bold');
        }

        if (iconHtml) {
          triggerIconSpan.innerHTML = iconHtml;
          triggerIconSpan.style.display = 'inline-flex';
        } else {
          triggerIconSpan.innerHTML = '';
          triggerIconSpan.style.display = 'none';
        }
      }
      updateOptionsList();
    }

    function positionMenu() {
      const triggerRect = trigger.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;
      const spaceBelow = viewportHeight - triggerRect.bottom - 16;
      const spaceAbove = triggerRect.top - 16;

      const openUpwards = spaceBelow < 210 && spaceAbove > spaceBelow;

      if (openUpwards) {
        menu.style.top = 'auto';
        menu.style.bottom = '100%';
        menu.style.marginTop = '0px';
        menu.style.marginBottom = '6px';
        menu.style.maxHeight = Math.min(240, Math.max(120, spaceAbove)) + 'px';
      } else {
        menu.style.bottom = 'auto';
        menu.style.top = '100%';
        menu.style.marginBottom = '0px';
        menu.style.marginTop = '6px';
        menu.style.maxHeight = Math.min(240, Math.max(120, spaceBelow)) + 'px';
      }

      // Check horizontal positioning
      menu.style.left = '0px';
      menu.style.right = 'auto';
      if (triggerRect.left > viewportWidth / 2 || (triggerRect.left + 220) > viewportWidth) {
        menu.style.left = 'auto';
        menu.style.right = '0px';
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
    selectEl.addEventListener('input', syncTriggerText);
    selectEl.addEventListener('reset', () => setTimeout(syncTriggerText, 0));

    if (selectEl.form) {
      selectEl.form.addEventListener('reset', () => {
        setTimeout(syncTriggerText, 0);
      });
    }

    selectEl._customSelectSync = syncTriggerText;

    try {
      const observer = new MutationObserver(() => {
        syncTriggerText();
      });
      observer.observe(selectEl, { childList: true, subtree: true, attributes: true });
    } catch (_) {}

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
    initAll: initAllCustomSelects,
    sync: function (selectEl) {
      if (selectEl && typeof selectEl._customSelectSync === 'function') {
        selectEl._customSelectSync();
      }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllCustomSelects);
  } else {
    initAllCustomSelects();
  }
})();
