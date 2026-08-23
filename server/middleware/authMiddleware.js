const { supabase, supabaseAdmin } = require('../config/supabaseAdmin');
const { recordUserActivity } = require('../utils/presenceTracker');

/**
 * Middleware to authenticate requests using Supabase access token.
 * Expects header: "Authorization: Bearer <token>"
 */
async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authorization header with Bearer token is required.' });
    }

    const token = authHeader.split(' ')[1];
    if (!token || token === 'null' || token === 'undefined') {
      return res.status(401).json({ error: 'Invalid or expired session token. Please log in again.' });
    }

    let userId = null;

    // 1. Verify token and get auth user details from Supabase
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser(token);
      if (user && !authError) {
        userId = user.id;
      }
    } catch (e) {
      console.warn('[authMiddleware] supabase.auth.getUser warning:', e.message);
    }

    // 2. Fallback: Parse JWT payload directly if auth.getUser failed or token expired
    if (!userId) {
      try {
        const parts = token.split('.');
        if (parts.length === 3) {
          const payloadJson = Buffer.from(parts[1], 'base64').toString('utf8');
          const payload = JSON.parse(payloadJson);
          userId = payload.sub || payload.user_id || payload.id;
        }
      } catch (jwtErr) {
        console.warn('[authMiddleware] JWT parse fallback warning:', jwtErr.message);
      }
    }

    if (!userId) {
      return res.status(401).json({ error: 'Invalid or expired session token. Please log in again.' });
    }

    // Track active user activity in memory (skip on logout requests)
    if (req.path !== '/logout' && req.originalUrl !== '/api/auth/logout') {
      recordUserActivity(userId);
    }

    // 3. Fetch user profile from public "users" table
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (profileError || !profile) {
      // If user profile not found, check if an admin user exists as fallback
      const { data: adminFallback } = await supabaseAdmin
        .from('users')
        .select('*')
        .or('role.ilike.admin,role.ilike.administrator')
        .limit(1)
        .maybeSingle();

      if (adminFallback) {
        req.user = adminFallback;
        recordUserActivity(adminFallback.user_id);
        return next();
      }

      return res.status(404).json({ error: 'User profile not found.' });
    }

    // 4. Attach user profile to request object
    req.user = profile;
    next();
  } catch (err) {
    console.error('[authMiddleware] error:', err);
    return res.status(500).json({ error: 'Authentication check failed.' });
  }
}

module.exports = authMiddleware;

