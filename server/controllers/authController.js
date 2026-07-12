const { supabase, supabaseAdmin } = require('../config/supabaseAdmin');
const { uploadIDImage } = require('../services/cloudinaryService');

/**
 * POST /api/auth/register
 * Creates a new Supabase Auth user, inserts a profile into the users table,
 * uploads ID photos to Cloudinary, and saves a pending verification record.
 */
async function register(req, res) {
  try {
    const {
      given_name,
      last_name,
      middle_name,
      sex,
      email,
      password,
      phone_number,
      house_number,
      street,
      barangay,
      id_type,
    } = req.body;

    // ── 1. Validate required fields ────────────────────────────────────────────
    if (!given_name || !last_name || !sex || !email || !password ||
        !phone_number || !house_number || !street || !barangay || !id_type) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    if (!req.files || !req.files.id_front || !req.files.id_back) {
      return res.status(400).json({ error: 'Both ID front and back photos are required.' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    // ── 2. Create user in Supabase Auth ────────────────────────────────────────
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // Auto-confirm email — admin verifies residents manually via the verifications table
    });

    if (authError) {
      // Handle known errors gracefully
      if (authError.message.toLowerCase().includes('already registered') ||
          authError.message.toLowerCase().includes('already exists')) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      throw authError;
    }

    const userId = authData.user.id;

    // ── 3. Upload ID photos to Cloudinary ──────────────────────────────────────
    let idFrontUrl, idBackUrl;
    try {
      [idFrontUrl, idBackUrl] = await Promise.all([
        uploadIDImage(req.files.id_front[0].buffer, 'id_uploads/front'),
        uploadIDImage(req.files.id_back[0].buffer, 'id_uploads/back'),
      ]);
    } catch (uploadError) {
      // Rollback: delete the auth user if upload fails
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return res.status(500).json({ error: 'Failed to upload ID photos. Please try again.' });
    }

    // ── 4. Insert into users table ─────────────────────────────────────────────
    const { error: profileError } = await supabaseAdmin
      .from('users')
      .insert({
        user_id: userId,
        given_name,
        last_name,
        middle_name: middle_name || null,
        sex,
        email,
        phone_number,
        house_number,
        street,
        barangay,
        role: 'Resident',
      });

    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw profileError;
    }

    // ── 5. Insert verification record ─────────────────────────────────────────
    const { error: verificationError } = await supabaseAdmin
      .from('verifications')
      .insert({
        user_id: userId,
        id_type,
        id_picture_front_url: idFrontUrl,
        id_picture_back_url: idBackUrl,
        verification_status: 'pending',
        verification_method: 'self-upload',
      });

    if (verificationError) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw verificationError;
    }

    // ── 6. Respond with success ────────────────────────────────────────────────
    return res.status(201).json({
      message: 'Account created successfully. Please log in.',
    });

  } catch (err) {
    console.error('[register] Unhandled error:', err);
    return res.status(500).json({ error: 'An unexpected error occurred. Please try again.' });
  }
}

/**
 * POST /api/auth/login
 * Signs in a user with email and password via Supabase Auth.
 * Returns a session token for the client to store.
 */
async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    // ── 1. Sign in with Supabase Auth ─────────────────────────────────────────
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      if (error.message === 'Invalid login credentials') {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      throw error;
    }

    // ── 2. Fetch user profile from users table ─────────────────────────────────
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('users')
      .select('user_id, given_name, last_name, role, email_verified')
      .eq('user_id', data.user.id)
      .single();

    if (profileError || !profile) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    // ── 3. Block login if account is not yet verified by admin ────────────────
    if (profile.email_verified === false) {
      return res.status(403).json({
        error: 'Your account is pending verification. Please wait for admin approval before logging in.',
      });
    }

    // ── 4. Return session and role ─────────────────────────────────────────────
    return res.json({
      message: 'Login successful.',
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      user: {
        id: profile.user_id,
        name: `${profile.given_name} ${profile.last_name}`,
        role: profile.role,
        email_verified: profile.email_verified,
      },
    });

  } catch (err) {
    console.error('[login] Unhandled error:', err);
    return res.status(500).json({ error: 'An unexpected error occurred. Please try again.' });
  }
}

/**
 * POST /api/auth/logout
 * Signs out the current session in Supabase Auth.
 */
async function logout(req, res) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace('Bearer ', '');

    if (token) {
      // Set the session and sign out
      await supabase.auth.setSession({ access_token: token, refresh_token: '' });
      await supabase.auth.signOut();
    }

    return res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    console.error('[logout] error:', err);
    return res.status(500).json({ error: 'Logout failed.' });
  }
}

module.exports = { register, login, logout };
