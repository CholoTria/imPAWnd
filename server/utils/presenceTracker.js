/**
 * In-memory presence tracker for active/online users in imPAWnd.
 * Tracks user activity based on HTTP requests, socket presence, and heartbeats.
 */

const activeUsers = new Map(); // userId -> timestamp ms

/**
 * Record user activity (called on every authenticated request or heartbeat)
 * @param {string} userId 
 */
function recordUserActivity(userId) {
  if (userId) {
    activeUsers.set(String(userId), Date.now());
  }
}

/**
 * Remove user activity on logout or disconnect
 * @param {string} userId 
 */
function removeUserActivity(userId) {
  if (userId) {
    activeUsers.delete(String(userId));
  }
}

/**
 * Check if a user is currently online
 * @param {string} userId 
 * @param {number} thresholdMs - Default 2 minutes
 * @returns {boolean}
 */
function isUserOnline(userId, thresholdMs = 120000) {
  if (!userId) return false;
  const uid = String(userId);
  const lastActive = activeUsers.get(uid);
  if (!lastActive) return false;
  const isOnline = (Date.now() - lastActive) < thresholdMs;
  if (!isOnline) {
    activeUsers.delete(uid); // Clean up stale entry
  }
  return isOnline;
}

/**
 * Get a set of all currently online user IDs
 * @param {number} thresholdMs 
 * @returns {Set<string>}
 */
function getOnlineUserIds(thresholdMs = 120000) {
  const now = Date.now();
  const online = new Set();
  for (const [userId, lastActive] of activeUsers.entries()) {
    if (now - lastActive < thresholdMs) {
      online.add(userId);
    } else {
      activeUsers.delete(userId);
    }
  }
  return online;
}

module.exports = {
  recordUserActivity,
  removeUserActivity,
  isUserOnline,
  getOnlineUserIds,
};
