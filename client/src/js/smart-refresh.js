/**
 * imPAWnd Smart Auto-Refresh & Realtime Synchronization Engine
 * 
 * Provides intelligent, event-driven data updates without continuous full re-renders
 * or UI disruption. Subscribes to Supabase Realtime when available and employs
 * smart hash comparison to ensure DOM updates only occur when data actually changes.
 */

(function(window) {
  'use strict';

  // In-memory subscription registry
  const subscribers = new Map(); // channelName -> Set of callback functions
  const dataCache = new Map();   // key -> serialized string hash
  let supabaseClient = null;
  let isInitialized = false;
  let activeChannels = new Set();
  let broadcastBus = null;

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      broadcastBus = new BroadcastChannel('impawnd_realtime_events');
      broadcastBus.onmessage = (event) => {
        if (event && event.data && event.data.channel) {
          SmartRefresh._notifyLocal(event.data.channel, event.data.payload || {});
        }
      };
    }
  } catch (e) {
    console.warn('[SmartRefresh] BroadcastChannel not supported:', e);
  }

  // LocalStorage storage event fallback for cross-tab sync
  window.addEventListener('storage', (e) => {
    if (e.key === 'impawnd_realtime_event' && e.newValue) {
      try {
        const data = JSON.parse(e.newValue);
        if (data && data.channel) {
          SmartRefresh._notifyLocal(data.channel, data.payload || {});
        }
      } catch (_) {}
    }
  });

  /**
   * Fast, stable serialization for comparing datasets
   */
  function stableStringify(obj) {
    if (obj === null || typeof obj !== 'object') {
      return JSON.stringify(obj);
    }
    if (Array.isArray(obj)) {
      return '[' + obj.map(stableStringify).join(',') + ']';
    }
    const keys = Object.keys(obj).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(obj[k])).join(',') + '}';
  }

  /**
   * Simple hash code generator from string
   */
  function hashString(str) {
    let hash = 0;
    if (!str || str.length === 0) return hash;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash |= 0; // Convert to 32bit integer
    }
    return hash;
  }

  /**
   * Fetch unread notifications count and update all navbar badges
   */
  async function updateNavNotificationBadges() {
    try {
      const badges = document.querySelectorAll('.nav-notif-badge, #nav-notif-badge');
      if (!badges || badges.length === 0) return;

      const token = sessionStorage.getItem('access_token') || localStorage.getItem('access_token');
      const headers = token ? { 'Authorization': 'Bearer ' + token } : {};

      let userRole = '';
      try {
        const u = JSON.parse(sessionStorage.getItem('user') || localStorage.getItem('user') || '{}');
        userRole = (u.role || '').toLowerCase();
      } catch (_) {}

      const endpoint = (userRole === 'admin' || userRole === 'administrator')
        ? '/api/notifications/admin'
        : '/api/notifications/resident';

      const res = await fetch(endpoint, { headers });
      if (!res.ok) {
        if (res.status === 401) {
          localStorage.clear();
          window.location.href = '/login.html';
        }
        return;
      }
      const data = await res.json();

      let unreadCount = 0;
      if (data && data.unreadCounts) {
        if (typeof data.unreadCounts.all === 'number') {
          unreadCount = data.unreadCounts.all;
        } else {
          unreadCount = (data.unreadCounts.accounts || 0) + (data.unreadCounts.incidents || 0) + (data.unreadCounts.pound || 0);
        }
      } else if (Array.isArray(data?.notifications)) {
        unreadCount = data.notifications.filter(n => n.unread).length;
      }

      badges.forEach(b => {
        if (unreadCount > 0) {
          b.textContent = unreadCount > 99 ? '99+' : unreadCount;
          b.classList.remove('hidden');
          b.style.display = 'inline-flex';
        } else {
          b.classList.add('hidden');
          b.style.display = 'none';
        }
      });
    } catch (_) {}
  }

  const SmartRefresh = {
    /**
     * Initialize Realtime connection with Supabase
     */
    async init() {
      if (isInitialized) return;
      isInitialized = true;

      try {
        let config = { supabaseUrl: '', supabaseAnonKey: '' };
        try {
          const res = await fetch('/api/realtime/config');
          if (res.ok) {
            config = await res.json();
          }
        } catch (e) {}

        // Dynamically load Supabase JS if not present on page
        if (!window.supabase && typeof createClient !== 'function' && config.supabaseUrl && config.supabaseAnonKey) {
          await new Promise((resolve) => {
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
            script.onload = () => resolve();
            script.onerror = () => resolve();
            document.head.appendChild(script);
          });
        }

        const createSupabase = window.supabase?.createClient || (typeof createClient === 'function' ? createClient : null);

        if (createSupabase && config.supabaseUrl && config.supabaseAnonKey) {
          supabaseClient = createSupabase(config.supabaseUrl, config.supabaseAnonKey);
          this._initSupabaseRealtime();
        }
      } catch (err) {
        console.warn('[SmartRefresh] Supabase Realtime init warning (falling back to smart hash sync):', err);
      }

      // Background Smart Sync (lightweight hash comparison every 3s when tab is active)
      setInterval(() => {
        if (!document.hidden && subscribers.size > 0) {
          this.notifyAll({ source: 'smart_sync' });
        }
      }, 3000);

      // Auto Sync Nav Notification Badges
      updateNavNotificationBadges();
      setInterval(() => {
        if (!document.hidden) {
          updateNavNotificationBadges();
        }
      }, 5000);

      // Heartbeat ping for online/offline presence tracking (every 60s)
      let _heartbeatIntervalId = null;
      const _sendHeartbeat = () => {
        try {
          const token = sessionStorage.getItem('access_token') || localStorage.getItem('access_token');
          if (token && !document.hidden) {
            fetch('/api/auth/heartbeat', {
              method: 'POST',
              headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' }
            }).then(res => {
              if (res.status === 401) {
                sessionStorage.clear();
                localStorage.clear();
                window.location.href = '/login.html';
              }
            }).catch(() => {});
          }
        } catch (_) {}
      };
      _sendHeartbeat(); // Send immediately on load
      _heartbeatIntervalId = setInterval(_sendHeartbeat, 60000); // Then every 60 seconds

      // Expose stop method so logout can kill heartbeat before removing presence
      this._heartbeatIntervalId = _heartbeatIntervalId;
      this._sendHeartbeat = _sendHeartbeat;

      // Handle Tab Visibility (re-check on focus without blind reload)
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          _sendHeartbeat(); // Send heartbeat on tab focus
          updateNavNotificationBadges();
          this.notifyAll('visibility_resumed');
        }
      });
    },

    /**
     * Wire up Supabase Realtime postgres_changes listeners
     */
    _initSupabaseRealtime() {
      if (!supabaseClient) return;

      const tables = ['reports', 'incidents', 'animals', 'users', 'verifications', 'user_suspensions', 'notifications', 'system_settings'];
      
      tables.forEach(table => {
        try {
          const channel = supabaseClient
            .channel(`public:${table}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: table }, payload => {
              this.notify(table, payload);
            })
            .subscribe();
          
          activeChannels.add(channel);
        } catch (e) {
          console.warn(`[SmartRefresh] Failed to subscribe to realtime table: ${table}`, e);
        }
      });
    },

    /**
     * Subscribe to one or more data topics/channels.
     * @param {string|string[]} channels - e.g. 'reports', 'animals', or ['reports', 'incidents']
     * @param {Function} callback - Function called when data change is detected
     * @param {Object} [options] - Options: { debounceMs: 300 }
     * @returns {Function} Unsubscribe function
     */
    subscribe(channels, callback, options = {}) {
      if (!isInitialized) {
        this.init();
      }

      const channelList = Array.isArray(channels) ? channels : [channels];
      const debounceMs = options.debounceMs || 300;
      
      let timer = null;
      const debouncedCallback = (payload) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          callback(payload);
        }, debounceMs);
      };

      channelList.forEach(ch => {
        if (!subscribers.has(ch)) {
          subscribers.set(ch, new Set());
        }
        subscribers.get(ch).add(debouncedCallback);
      });

      return () => {
        channelList.forEach(ch => {
          const set = subscribers.get(ch);
          if (set) {
            set.delete(debouncedCallback);
          }
        });
      };
    },

    /**
     * Internal notify local subscribers without broadcasting loop
     */
    _notifyLocal(channel, payload = {}) {
      const set = subscribers.get(channel);
      if (set && set.size > 0) {
        set.forEach(cb => {
          try {
            cb(payload);
          } catch (err) {
            console.error(`[SmartRefresh] Error in subscriber callback for ${channel}:`, err);
          }
        });
      }
    },

    /**
     * Manually notify subscribers of a channel that data changed and broadcast to other tabs.
     */
    notify(channel, payload = {}) {
      this._notifyLocal(channel, payload);

      // Broadcast across tabs via BroadcastChannel
      try {
        if (broadcastBus) {
          broadcastBus.postMessage({ channel, payload, timestamp: Date.now() });
        }
      } catch (_) {}

      // Fallback broadcast via LocalStorage
      try {
        localStorage.setItem('impawnd_realtime_event', JSON.stringify({ channel, payload, timestamp: Date.now() }));
      } catch (_) {}
    },

    /**
     * Notify all channels (e.g. on window focus or global sync)
     */
    notifyAll(payload = {}) {
      subscribers.forEach((set, ch) => {
        this._notifyLocal(ch, payload);
      });
    },

    /**
     * Compare previous and new data. Returns true ONLY if data has actually changed.
     */
    hasDataChanged(cacheKey, newData) {
      if (newData === undefined || newData === null) return false;
      const newHash = hashString(stableStringify(newData));
      const oldHash = dataCache.get(cacheKey);

      if (oldHash === newHash) {
        return false; // Data is identical
      }

      dataCache.set(cacheKey, newHash);
      return true; // Data has changed
    },

    /**
     * Clear cached hash for a key (forces next update to detect change)
     */
    invalidateCache(cacheKey) {
      if (cacheKey) dataCache.delete(cacheKey);
      else dataCache.clear();
    },

    /**
     * Helper to preserve scroll position and focus across DOM updates
     */
    preserveUIState(renderFn) {
      const scrollX = window.scrollX;
      const scrollY = window.scrollY;
      const activeEl = document.activeElement;
      const activeId = activeEl ? activeEl.id : null;
      let selectionStart = null;
      let selectionEnd = null;

      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        try {
          selectionStart = activeEl.selectionStart;
          selectionEnd = activeEl.selectionEnd;
        } catch (e) {}
      }

      // Execute render
      renderFn();

      // Restore scroll
      window.scrollTo(scrollX, scrollY);

      // Restore focus if appropriate
      if (activeId) {
        const restoredEl = document.getElementById(activeId);
        if (restoredEl && document.activeElement !== restoredEl) {
          try {
            restoredEl.focus();
            if (selectionStart !== null && selectionEnd !== null) {
              restoredEl.setSelectionRange(selectionStart, selectionEnd);
            }
          } catch (e) {}
        }
      }
    },

    /**
     * Check if a modal is currently open or user is actively typing in a form
     */
    isUserInteracting() {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
        return true;
      }
      return false;
    },

    /**
     * Stop sending heartbeat pings (call before logout to prevent presence race)
     */
    stopHeartbeat() {
      if (this._heartbeatIntervalId) {
        clearInterval(this._heartbeatIntervalId);
        this._heartbeatIntervalId = null;
      }
    },

    /**
     * Manually trigger navbar notification badge update
     */
    updateNavNotificationBadges() {
      return updateNavNotificationBadges();
    }
  };

  // Expose globally
  window.SmartRefresh = SmartRefresh;

  // Auto-init when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => SmartRefresh.init());
  } else {
    SmartRefresh.init();
  }

})(typeof window !== 'undefined' ? window : this);
