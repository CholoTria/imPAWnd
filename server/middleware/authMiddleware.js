const { supabase, supabaseAdmin } = require('../config/supabaseAdmin');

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
    
    // 1. Verify token and get auth user details from Supabase
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) {
      return res.status(401).json({ error: 'Invalid or expired session token.' });
    }

    // 2. Fetch additional user profile from our public "users" table
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('user_id', user.id)
      .single();

    if (profileError || !profile) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    // 3. Attach user profile to request object
    req.user = profile;
    next();
  } catch (err) {
    console.error('[authMiddleware] error:', err);
    return res.status(500).json({ error: 'Authentication check failed.' });
  }
}

module.exports = authMiddleware;
