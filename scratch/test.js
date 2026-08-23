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