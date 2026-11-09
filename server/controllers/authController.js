const { supabase, supabaseAdmin } = require('../config/supabaseAdmin');
const { uploadIDImage } = require('../services/cloudinaryService');
const { sendWelcomePendingEmail } = require('../services/mailerService');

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
        !phone_number || !street || !barangay) {
      return res.status(400).json({ error: 'All required registration fields must be provided.' });
    }

    if (/\d/.test(given_name) || /\d/.test(last_name) || (middle_name && /\d/.test(middle_name))) {
      return res.status(400).json({ error: 'First, Last, and Middle names cannot contain numbers.' });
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
        email_verified: false,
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
        id_type: id_type || null,
        id_picture_front_url: idFrontUrl,
        id_picture_back_url: idBackUrl,
        verification_status: 'pending',
        verification_method: 'self-upload',
      });

    if (verificationError) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw verificationError;
    }

    // ── 6. Send welcome email in the background (do not block the HTTP response) ─
    sendWelcomePendingEmail(email, given_name).catch((mailErr) => {
      console.error('[register] Welcome email failed (account was still created):', mailErr.message);
    });

    // ── 7. Respond with success ────────────────────────────────────────────────
    return res.status(201).json({
      message: 'Account created successfully. Please log in.',
    });

  } catch (err) {
    console.error('[register] Unhandled error:', err, err?.cause ? `Cause: ${err.cause}` : '');
    let errorMessage = err.message || 'An unexpected error occurred. Please try again.';
    if (errorMessage.toLowerCase().includes('fetch failed')) {
      errorMessage = 'Network connection to authentication/storage service failed or timed out. Please check your internet connection and try again.';
    }
    return res.status(500).json({ error: errorMessage });
  }
}

// Rate limiter state for login attempts: email -> { attempts: number, lockUntil: number, lastAttempt: number }
const loginAttemptTracker = new Map();

function getLockoutDurationSeconds(attempts) {
  if (attempts === 5) return 30;           // 5th try: 30 seconds
  if (attempts === 6) return 60;           // 6th try: 1 minute
  if (attempts === 7) return 180;          // 7th try: 3 minutes
  if (attempts === 8) return 300;          // 8th try: 5 minutes
  if (attempts >= 9) return 600;          // 9th+ try: 10 minutes (maximum)
  return 0;
}

function formatLockoutTime(seconds) {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (secs === 0) return `${mins} minute${mins === 1 ? '' : 's'}`;
  return `${mins} minute${mins === 1 ? '' : 's'} ${secs} second${secs === 1 ? '' : 's'}`;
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

    const normalizedEmail = email.trim().toLowerCase();
    const now = Date.now();

    // Clean up tracker entry if older than 24h
    let tracker = loginAttemptTracker.get(normalizedEmail);
    if (tracker && (now - tracker.lastAttempt > 86400000)) {
      loginAttemptTracker.delete(normalizedEmail);
      tracker = null;
    }

    if (!tracker) {
      tracker = { attempts: 0, lockUntil: 0, lastAttempt: now };
    }

    // Check active lockout
    if (tracker.lockUntil && now < tracker.lockUntil) {
      const remainingSec = Math.ceil((tracker.lockUntil - now) / 1000);
      return res.status(429).json({
        error: `Too many failed attempts. Account temporarily locked for ${formatLockoutTime(remainingSec)}.`,
        lockoutSeconds: remainingSec,
        attempts: tracker.attempts,
        code: 'TOO_MANY_ATTEMPTS'
      });
    }

    // ── 1. Sign in with Supabase Auth ─────────────────────────────────────────
    const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });

    if (error) {
      tracker.attempts += 1;
      tracker.lastAttempt = now;

      // Check if user exists in database to specify whether email is wrong or password is wrong
      const { data: userExists } = await supabaseAdmin
        .from('users')
        .select('user_id')
        .eq('email', normalizedEmail)
        .maybeSingle();

      const isEmailNotFound = !userExists;
      const specificError = isEmailNotFound
        ? 'No account is associated with this email address.'
        : 'Incorrect password. Please try again.';
      const reasonCode = isEmailNotFound ? 'EMAIL_NOT_FOUND' : 'INVALID_PASSWORD';

      const lockSec = getLockoutDurationSeconds(tracker.attempts);
      if (lockSec > 0) {
        tracker.lockUntil = now + (lockSec * 1000);
        loginAttemptTracker.set(normalizedEmail, tracker);
        return res.status(429).json({
          error: specificError,
          lockoutMessage: `Too many failed login attempts. Account temporarily locked for ${formatLockoutTime(lockSec)}.`,
          lockoutSeconds: lockSec,
          attempts: tracker.attempts,
          code: 'TOO_MANY_ATTEMPTS',
          reasonCode: reasonCode
        });
      }

      loginAttemptTracker.set(normalizedEmail, tracker);

      if (isEmailNotFound) {
        return res.status(404).json({
          error: specificError,
          attempts: tracker.attempts,
          remainingAttempts: Math.max(0, 5 - tracker.attempts),
          code: reasonCode
        });
      }

      return res.status(401).json({
        error: specificError,
        attempts: tracker.attempts,
        remainingAttempts: Math.max(0, 5 - tracker.attempts),
        code: reasonCode
      });
    }

    // Reset tracker on successful login
    loginAttemptTracker.delete(normalizedEmail);

    // ── 2. Fetch user profile from users table ─────────────────────────────────
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('users')
      .select('user_id, given_name, middle_name, last_name, role, email_verified, id_verified, account_status')
      .eq('user_id', data.user.id)
      .single();

    if (profileError || !profile) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    // ── 3. Record presence immediately on login ──────────────────────────────
    const { recordUserActivity } = require('../utils/presenceTracker');
    recordUserActivity(profile.user_id);

    // ── 4. Return session and role (Allow login; verified check will be handled in frontend) ────────────────
    const fullName = [profile.given_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ');

    return res.json({
      message: 'Login successful.',
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      user: {
        id: profile.user_id,
        name: fullName,
        role: profile.role,
        email_verified: profile.email_verified,
        id_verified: profile.id_verified,
        account_status: profile.account_status || 'Active',
      },
    });

  } catch (err) {
    console.error('[login] Unhandled error:', err);
    return res.status(500).json({ error: 'An unexpected error occurred. Please try again.' });
  }
}

/**
 * POST /api/auth/logout
 * Signs out the current session in Supabase Auth and removes presence instantly.
 */
async function logout(req, res) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    let userId = req.body?.user_id || req.user?.user_id || null;

    if (!userId && token) {
      try {
        const parts = token.split('.');
        if (parts.length === 3) {
          let b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          while (b64.length % 4) b64 += '=';
          const payload = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
          userId = payload.sub || payload.user_id || payload.id || userId;
        }
      } catch (_) {}
    }

    if (userId) {
      const { removeUserActivity } = require('../utils/presenceTracker');
      removeUserActivity(String(userId));
    }

    return res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    console.error('[logout] error:', err);
    return res.status(500).json({ error: 'Logout failed.' });
  }
}

/**
 * POST /api/auth/heartbeat
 * Records user activity for real-time online/offline presence tracking.
 */
async function heartbeat(req, res) {
  try {
    if (req.user?.user_id) {
      const { recordUserActivity } = require('../utils/presenceTracker');
      recordUserActivity(req.user.user_id);
    }
    return res.json({ status: 'ok', online: true });
  } catch (err) {
    return res.json({ status: 'ok' });
  }
}

/**
 * GET /api/auth/status
 * Returns current verification and suspension status for the logged-in user.
 */
async function getStatus(req, res) {
  try {
    const { data: verification, error: verificationError } = await supabaseAdmin
      .from('verifications')
      .select('verification_id, verification_status, rejection_reason, id_type, id_picture_front_url, id_picture_back_url, submitted_at')
      .eq('user_id', req.user.user_id)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (verificationError) throw verificationError;

    let suspensionDetails = null;
    if (req.user.account_status === 'Suspended') {
      const { getSuspensionDetailsForUser } = require('./adminController');
      suspensionDetails = await getSuspensionDetailsForUser(req.user.user_id);
    }

    return res.json({
      email_verified: req.user.email_verified,
      id_verified: req.user.id_verified,
      account_status: req.user.account_status || 'Active',
      suspension_reason: suspensionDetails?.suspension_reason || null,
      suspended_at: suspensionDetails?.suspended_at || null,
      suspended_by_name: suspensionDetails?.suspended_by_name || null,
      user: {
        ...req.user,
        account_status: req.user.account_status || 'Active',
        suspension_reason: suspensionDetails?.suspension_reason || null,
        suspended_at: suspensionDetails?.suspended_at || null,
        suspended_by_name: suspensionDetails?.suspended_by_name || null,
      },
      verification: verification || null
    });
  } catch (err) {
    console.error('[getStatus] error:', err);
    return res.status(500).json({ error: 'Failed to retrieve status.' });
  }
}

/**
 * GET /api/auth/verify-email
 * Links verification click directly to updating database entry.
 */
async function verifyEmail(req, res) {
  try {
    const { email } = req.query;

    if (!email) {
      return res.status(400).send('<h1>Verification failed</h1><p>Email parameter is missing.</p>');
    }

    // Update email_verified in public.users
    const { error } = await supabaseAdmin
      .from('users')
      .update({ email_verified: true })
      .eq('email', email);

    if (error) throw error;

    return res.redirect('/dashboard/user-dashboard.html?email_verified=1');
  } catch (err) {
    console.error('[verifyEmail] error:', err);
    return res.status(500).send('<h1>Verification failed</h1><p>An unexpected error occurred during email verification.</p>');
  }
}

/**
 * POST /api/auth/resend-verification
 * Resends the verification email to the logged-in resident.
 */
async function resendVerification(req, res) {
  try {
    const { email, given_name } = req.user;
    await sendWelcomePendingEmail(email, given_name);
    return res.json({ message: 'Verification email resent successfully.' });
  } catch (err) {
    console.error('[resendVerification] error:', err);
    return res.status(500).json({ error: 'Failed to resend verification email.' });
  }
}

/**
 * GET /api/auth/me
 * Returns the full profile of the currently authenticated user with suspension info.
 */
async function getProfile(req, res) {
  try {
    const profile = req.user;
    let suspensionDetails = null;
    if (profile.account_status === 'Suspended') {
      const { getSuspensionDetailsForUser } = require('./adminController');
      suspensionDetails = await getSuspensionDetailsForUser(profile.user_id);
    }

    // Fetch verification record for id_type and verification_status
    const { data: verification } = await supabaseAdmin
      .from('verifications')
      .select('id_type, verification_status, id_picture_front_url, id_picture_back_url')
      .eq('user_id', profile.user_id)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    return res.json({
      user: {
        user_id: profile.user_id,
        given_name: profile.given_name,
        last_name: profile.last_name,
        middle_name: profile.middle_name,
        sex: profile.sex,
        email: profile.email,
        phone_number: profile.phone_number,
        house_number: profile.house_number,
        street: profile.street,
        barangay: profile.barangay,
        role: profile.role,
        id_type: verification?.id_type || 'National ID',
        id_status: verification?.verification_status || (profile.id_verified ? 'verified' : 'pending'),
        email_verified: profile.email_verified,
        id_verified: profile.id_verified,
        account_status: profile.account_status || 'Active',
        suspension_reason: suspensionDetails?.suspension_reason || null,
        suspended_at: suspensionDetails?.suspended_at || null,
        suspended_by_name: suspensionDetails?.suspended_by_name || null,
        created_at: profile.created_at,
        updated_at: profile.updated_at,
      },
    });
  } catch (err) {
    console.error('[getProfile] error:', err);
    return res.status(500).json({ error: 'Failed to retrieve profile.' });
  }
}

/**
 * PATCH /api/auth/me
 * Updates the profile of the currently authenticated user in both users and verifications tables.
 */
async function updateProfile(req, res) {
  try {
    const userId = req.user.user_id;
    const allowedFields = [
      'given_name', 'last_name', 'middle_name', 'sex',
      'phone_number', 'email', 'house_number', 'street', 'barangay'
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const newIdType = req.body.id_type ? String(req.body.id_type).trim() : null;

    if (Object.keys(updates).length === 0 && !newIdType) {
      return res.status(400).json({ error: 'No valid fields to update.' });
    }

    // 1. Update public.users table
    let updatedUserData = req.user;
    if (Object.keys(updates).length > 0) {
      const { data, error } = await supabaseAdmin
        .from('users')
        .update(updates)
        .eq('user_id', userId)
        .select()
        .single();

      if (error) throw error;
      updatedUserData = data;
    }

    // 2. Sync email with Supabase Auth if email was changed
    if (updates.email && updates.email !== req.user.email) {
      try {
        await supabaseAdmin.auth.admin.updateUserById(userId, {
          email: updates.email
        });
      } catch (authErr) {
        console.warn('[updateProfile] Syncing auth email warning:', authErr.message);
      }
    }

    // 3. Update or sync verifications table
    let finalIdType = newIdType;
    if (newIdType) {
      const { data: existingVerif } = await supabaseAdmin
        .from('verifications')
        .select('verification_id, id_type')
        .eq('user_id', userId)
        .order('submitted_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingVerif) {
        const { error: verifErr } = await supabaseAdmin
          .from('verifications')
          .update({ id_type: newIdType })
          .eq('verification_id', existingVerif.verification_id);
        if (verifErr) console.warn('[updateProfile] Error updating verification id_type:', verifErr.message);
      } else {
        const { error: verifInsertErr } = await supabaseAdmin
          .from('verifications')
          .insert({
            user_id: userId,
            id_type: newIdType,
            verification_status: updatedUserData.id_verified ? 'verified' : 'pending',
            verification_method: 'self-upload',
            submitted_at: new Date().toISOString()
          });
        if (verifInsertErr) console.warn('[updateProfile] Error creating verification record:', verifInsertErr.message);
      }
    }

    return res.json({
      message: 'Profile updated successfully.',
      user: {
        user_id: updatedUserData.user_id,
        given_name: updatedUserData.given_name,
        last_name: updatedUserData.last_name,
        middle_name: updatedUserData.middle_name,
        sex: updatedUserData.sex,
        email: updatedUserData.email,
        phone_number: updatedUserData.phone_number,
        house_number: updatedUserData.house_number,
        street: updatedUserData.street,
        barangay: updatedUserData.barangay,
        role: updatedUserData.role,
        id_type: finalIdType || req.user.id_type || 'National ID',
        email_verified: updatedUserData.email_verified,
        id_verified: updatedUserData.id_verified,
        account_status: updatedUserData.account_status || 'Active',
        created_at: updatedUserData.created_at,
        updated_at: updatedUserData.updated_at,
      },
    });
  } catch (err) {
    console.error('[updateProfile] error:', err);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
}

/**
 * POST /api/auth/reapply-verification
 * Allows a resident with a rejected verification to resubmit updated personal info, ID type, and ID photos.
 */
async function reapplyVerification(req, res) {
  try {
    const userId = req.user.user_id;
    const {
      given_name,
      last_name,
      middle_name,
      sex,
      phone_number,
      house_number,
      street,
      barangay,
      id_type
    } = req.body;

    if (!id_type) {
      return res.status(400).json({ error: 'Government ID type is required.' });
    }

    if (!req.files || !req.files.id_front || !req.files.id_back) {
      return res.status(400).json({ error: 'Both ID front and back photos are required.' });
    }

    const { data: verification, error: fetchErr } = await supabaseAdmin
      .from('verifications')
      .select('verification_id, verification_status')
      .eq('user_id', userId)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fetchErr) throw fetchErr;

    if (!verification || verification.verification_status !== 'rejected') {
      return res.status(400).json({ error: 'You can only reapply after your verification has been rejected.' });
    }

    // 1. Update personal details in users table if provided
    const userUpdates = {};
    if (given_name) userUpdates.given_name = given_name.trim();
    if (last_name) userUpdates.last_name = last_name.trim();
    if (middle_name !== undefined) userUpdates.middle_name = middle_name ? middle_name.trim() : null;
    if (sex) userUpdates.sex = sex.trim();
    if (phone_number) userUpdates.phone_number = phone_number.trim();
    if (house_number) userUpdates.house_number = house_number.trim();
    if (street) userUpdates.street = street.trim();
    if (barangay) userUpdates.barangay = barangay.trim();

    if (Object.keys(userUpdates).length > 0) {
      const { error: userUpdateErr } = await supabaseAdmin
        .from('users')
        .update(userUpdates)
        .eq('user_id', userId);

      if (userUpdateErr) {
        console.error('[reapplyVerification] Error updating user details:', userUpdateErr);
        throw userUpdateErr;
      }
    }

    // 2. Upload new ID photos to Cloudinary
    let idFrontUrl, idBackUrl;
    try {
      [idFrontUrl, idBackUrl] = await Promise.all([
        uploadIDImage(req.files.id_front[0].buffer, 'id_uploads/front'),
        uploadIDImage(req.files.id_back[0].buffer, 'id_uploads/back'),
      ]);
    } catch (uploadError) {
      return res.status(500).json({ error: 'Failed to upload ID photos. Please try again.' });
    }

    // 3. Update verifications record
    const { error: updateErr } = await supabaseAdmin
      .from('verifications')
      .update({
        id_type,
        id_picture_front_url: idFrontUrl,
        id_picture_back_url: idBackUrl,
        verification_status: 'pending',
        rejection_reason: null,
        verified_at: null,
        verified_by: null,
        submitted_at: new Date().toISOString(),
      })
      .eq('verification_id', verification.verification_id);

    if (updateErr) throw updateErr;

    // Trigger automatic notification for Admins
    try {
      const { createNotificationHelper } = require('./notificationController');
      const uName = [given_name || req.user.given_name, last_name || req.user.last_name].filter(Boolean).join(' ') || 'Resident';
      await createNotificationHelper({
        title: 'Account Reverification Request',
        body: `User ${uName} has submitted a reverification request with updated information. Please review the application in the User Management module to update their status.`,
        type: 'Accounts',
        targetRoles: ['admin', 'administrator', 'system_admin']
      });
    } catch (notifErr) {
      console.warn('[reapplyVerification] Notification trigger warning:', notifErr.message);
    }

    return res.json({ message: 'Verification resubmitted successfully with updated details. Please wait for admin review.' });
  } catch (err) {
    console.error('[reapplyVerification] error:', err);
    return res.status(500).json({ error: err.message || 'Failed to resubmit verification.' });
  }
}

/**
 * POST /api/auth/change-password
 * Changes the password of the currently authenticated user.
 */
async function changePassword(req, res) {
  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }

    if (current_password === new_password) {
      return res.status(400).json({ error: 'New password must be different from current password.' });
    }

    if (current_password.length > 40) {
      return res.status(400).json({ error: 'Current password cannot exceed 40 characters.' });
    }

    if (new_password.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }

    if (new_password.length > 23) {
      return res.status(400).json({ error: 'New password cannot exceed 23 characters.' });
    }

    const email = req.user?.email;
    const userId = req.user?.user_id || req.user?.id;

    if (!email || !userId) {
      return res.status(401).json({ error: 'Authentication required. Please log in again.' });
    }

    // 1. Verify the current password by attempting to sign in
    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
      email: email,
      password: current_password,
    });

    if (signInError || !signInData?.user) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }

    // 2. Update the password using Supabase Admin with the authenticated user ID
    const targetUserId = signInData.user.id || userId;
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
      password: new_password
    });

    if (updateError) {
      console.error('[changePassword] Supabase update error:', updateError);
      return res.status(400).json({ error: updateError.message || 'Failed to update password in authentication service.' });
    }

    return res.json({ message: 'Password changed successfully.' });
  } catch (err) {
    console.error('[changePassword] error:', err);
    return res.status(500).json({ error: 'Failed to change password. Please try again.' });
  }
}

/**
 * POST /api/auth/forgot-password
 * Sends a password reset email to the user.
 * Always returns 200 for valid emails to avoid leaking whether an account exists.
 */
async function forgotPassword(req, res) {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required.' });
    }

    // Normalize email
    const normalizedEmail = email.trim().toLowerCase();

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    // Check if user exists in our users table
    const { data: user, error: userError } = await supabaseAdmin
      .from('users')
      .select('user_id, given_name, email')
      .eq('email', normalizedEmail)
      .maybeSingle();

    // Always return success to avoid leaking whether an account exists
    if (userError || !user) {
      console.log(`[forgotPassword] No user found for email: ${normalizedEmail}`);
      return res.json({ message: 'If an account exists, a password reset link has been sent.' });
    }

    // Generate password reset link using Supabase Admin
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: normalizedEmail,
      options: {
        redirectTo: `${process.env.BASE_URL || 'http://localhost:3000'}/login.html`
      }
    });

    if (linkError) {
      console.error('[forgotPassword] generateLink error:', linkError);
      return res.status(500).json({ error: 'Failed to generate reset link.' });
    }

    let resetUrl = linkData.properties?.action_link || linkData.action_link;

    if (!resetUrl) {
      console.error('[forgotPassword] No reset URL generated');
      return res.status(500).json({ error: 'Failed to generate reset link' });
    }

    // If BASE_URL is set (e.g. production domain), dynamically replace any localhost references generated by Supabase
    if (process.env.BASE_URL) {
      const cleanBase = process.env.BASE_URL.replace(/\/$/, '');
      resetUrl = resetUrl
        .replace(/http:\/\/localhost:3000/gi, cleanBase)
        .replace(/http%3A%2F%2Flocalhost%3A3000/gi, encodeURIComponent(cleanBase));
    }

    // Send reset email using existing mailer service
    try {
      const { sendResetPasswordEmail } = require('../services/mailerService');
      await sendResetPasswordEmail(user.email, user.given_name || 'User', resetUrl);
    } catch (mailErr) {
      console.warn('[forgotPassword] mailerService warning:', mailErr.message);
      console.log(`[forgotPassword] [LOCAL DEV RECOVERY LINK]: ${resetUrl}`);
    }

    return res.json({ message: 'If an account exists, a password reset link has been sent.' });
  } catch (err) {
    console.error('[forgotPassword] error:', err);
    return res.status(500).json({ error: 'Failed to send reset email. Please try again.' });
  }
}

/**
 * POST /api/auth/reset-password
 * Resets the user's password using a recovery token from Supabase.
 * The token is obtained from the recovery link sent via email.
 */
async function resetPassword(req, res) {
  try {
    const { token, new_password, confirm_password } = req.body;

    if (!token || !new_password || !confirm_password) {
      return res.status(400).json({ error: 'Token, new password, and confirm password are required.' });
    }

    if (new_password !== confirm_password) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }

    if (new_password.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }

    if (new_password.length > 23) {
      return res.status(400).json({ error: 'New password cannot exceed 23 characters.' });
    }

    // Verify the recovery token (JWT) and get the user
    const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);

    if (userError || !userData || !userData.user) {
      console.error('[resetPassword] Invalid or expired token:', userError);
      return res.status(400).json({ error: 'Invalid or expired reset token. Please request a new reset link.' });
    }

    const userId = userData.user.id;

    // Update the password using Supabase Admin
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: new_password
    });

    if (updateError) {
      console.error('[resetPassword] updateUserById error:', updateError);
      return res.status(400).json({ error: updateError.message || 'Failed to update password.' });
    }

    return res.json({ message: 'Password has been reset successfully. You can now log in with your new password.' });
  } catch (err) {
    console.error('[resetPassword] error:', err);
    return res.status(500).json({ error: 'Failed to reset password. Please try again.' });
  }
}

/**
 * POST /api/auth/reset-rate-limit
 * Helper endpoint for testing to clear rate limits and lockout.
 */
async function resetRateLimit(req, res) {
  const { email } = req.body || {};
  if (email && typeof email === 'string') {
    const norm = email.trim().toLowerCase();
    loginAttemptTracker.delete(norm);
    return res.json({ message: `Rate limit reset for ${norm}.` });
  }
  loginAttemptTracker.clear();
  return res.json({ message: 'All login rate limits cleared.' });
}

module.exports = { register, login, logout, heartbeat, getStatus, verifyEmail, resendVerification, getProfile, updateProfile, reapplyVerification, changePassword, forgotPassword, resetPassword, resetRateLimit };
