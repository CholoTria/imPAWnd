const { supabaseAdmin } = require('../config/supabaseAdmin');
const { capitalizeFirst, formatCapitalizedReason } = require('../utils/textFormatter');
const { isUserOnline } = require('../utils/presenceTracker');
const { sendWelcomePendingEmail } = require('../services/mailerService');

function formatUserFullName(user) {
  if (!user) return null;
  return [user.given_name, user.middle_name, user.last_name].filter(Boolean).join(' ') || null;
}

function pickBestVerificationRecord(records) {
  if (!records || records.length === 0) return null;

  const sorted = [...records].sort((a, b) => {
    const ta = new Date(a.verified_at || a.submitted_at || a.created_at || 0).getTime();
    const tb = new Date(b.verified_at || b.submitted_at || b.created_at || 0).getTime();
    return tb - ta;
  });

  return sorted.find(v => v.verification_status === 'verified')
    || sorted.find(v => v.verification_method)
    || sorted[0];
}

function buildVerificationMap(verifs) {
  const byUser = {};
  (verifs || []).forEach(v => {
    const key = String(v.user_id);
    if (!byUser[key]) byUser[key] = [];
    byUser[key].push(v);
  });

  const map = {};
  Object.entries(byUser).forEach(([userId, records]) => {
    map[userId] = pickBestVerificationRecord(records);
  });
  return map;
}

/**
 * Helper to fetch latest suspension details (reason, date, admin) for a user
 */
async function getSuspensionDetailsForUser(userId) {
  try {
    // 1. Check user_suspensions table first
    const { data: record, error: suspErr } = await supabaseAdmin
      .from('user_suspensions')
      .select('*')
      .eq('user_id', userId)
      .order('suspended_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (record && !suspErr) {
      let adminName = 'Admin';
      if (record.suspended_by) {
        const { data: adminUser } = await supabaseAdmin
          .from('users')
          .select('given_name, last_name')
          .eq('user_id', record.suspended_by)
          .maybeSingle();
        if (adminUser) {
          adminName = `${adminUser.given_name || ''} ${adminUser.last_name || ''}`.trim() || 'Admin';
        }
      }

      return {
        suspension_reason: record.reason || 'Violation of terms',
        suspended_at: record.suspended_at,
        suspended_by: record.suspended_by,
        suspended_by_name: adminName
      };
    }

    // 2. Fallback to notification parsing for legacy records
    const { data: recs, error } = await supabaseAdmin
      .from('notification_recipients')
      .select('notification_id, notifications(*)')
      .eq('user_id', userId);

    if (error || !recs) return null;

    const suspensionNotifs = recs
      .map(r => r.notifications)
      .filter(n => n && n.title === 'Account Suspended')
      .sort((a, b) => new Date(b.sent_at) - new Date(a.sent_at));

    if (suspensionNotifs.length === 0) return null;

    const latest = suspensionNotifs[0];
    let reason = 'Violation of terms';
    if (latest.body) {
      const match = latest.body.match(/Reason:\s*([^.]+?)(?:\.\s*You are currently unable|\.|$)/i);
      if (match && match[1]) {
        reason = match[1].trim();
      } else {
        reason = latest.body;
      }
    }

    let adminName = 'Admin';
    if (latest.sent_by) {
      const { data: adminUser } = await supabaseAdmin
        .from('users')
        .select('given_name, last_name')
        .eq('user_id', latest.sent_by)
        .maybeSingle();
      if (adminUser) {
        adminName = `${adminUser.given_name || ''} ${adminUser.last_name || ''}`.trim() || 'Admin';
      }
    }

    return {
      suspension_reason: reason,
      suspended_at: latest.sent_at,
      suspended_by: latest.sent_by,
      suspended_by_name: adminName
    };
  } catch (e) {
    console.warn('[getSuspensionDetailsForUser] warning:', e.message);
    return null;
  }
}

/**
 * GET /api/admin/users
 * Retrieve list of registered users.
 * Supports filtering by role, search (name/email), and pagination.
 */
async function getUsers(req, res) {
  try {
    const { role, search, account_status, page = 1, limit = 10 } = req.query;

    let query = supabaseAdmin
      .from('users')
      .select('*, verifications:verifications!verifications_user_id_fkey(*)', { count: 'exact' });

    // Filter by account_status if specified ('all' returns both Active and Suspended users)
    if (account_status && account_status.toLowerCase() !== 'all') {
      if (account_status.toLowerCase() === 'suspended') {
        query = query.eq('account_status', 'Suspended');
      } else if (account_status.toLowerCase() === 'active') {
        query = query.eq('account_status', 'Active');
      }
    }

    // Filter by role if specified
    if (role) {
      if (role.toLowerCase() === 'staff') {
        query = query.in('role', ['Admin', 'Caretaker', 'Dog Catcher']);
      } else {
        query = query.eq('role', role);
      }
    }

    // Apply search filter if specified
    if (search) {
      const q = `%${search}%`;
      query = query.or(`given_name.ilike.${q},last_name.ilike.${q},email.ilike.${q}`);
    }

    // Pagination
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const from = (pageNum - 1) * limitNum;
    const to = from + limitNum - 1;
    query = query.range(from, to).order('created_at', { ascending: false });

    const { data, count, error } = await query;

    if (error) throw error;

    const users = data || [];
    const userIds = users.map(u => u.user_id).filter(Boolean);

    // Collect all verifier IDs directly from each user's joined verifications
    const verifierIds = [];
    users.forEach(u => {
      const v = pickBestVerificationRecord(u.verifications);
      if (v?.verified_by) verifierIds.push(v.verified_by);
    });
    const uniqueVerifierIds = [...new Set(verifierIds.filter(Boolean))];

    let verifierNamesMap = {};
    if (uniqueVerifierIds.length > 0) {
      const { data: verifiers } = await supabaseAdmin
        .from('users')
        .select('user_id, given_name, middle_name, last_name')
        .in('user_id', uniqueVerifierIds);
      (verifiers || []).forEach(a => {
        verifierNamesMap[String(a.user_id)] = formatUserFullName(a);
      });
    }

    // 2. Derive latest suspension details directly from batch query (0 additional database calls)
    let suspensionMap = {};

    // 2b. Fetch full suspension history for returned users in ONE batch query
    let suspensionHistoryMap = {};
    if (userIds.length > 0) {
      try {
        const { data: allSuspensions } = await supabaseAdmin
          .from('user_suspensions')
          .select('*')
          .in('user_id', userIds)
          .order('suspended_at', { ascending: false });

        if (allSuspensions && allSuspensions.length > 0) {
          const adminIds = [...new Set(allSuspensions.map(s => s.suspended_by).concat(allSuspensions.map(s => s.lifted_by)).filter(Boolean))];
          let adminNamesMap = {};
          if (adminIds.length > 0) {
            const { data: admins } = await supabaseAdmin
              .from('users')
              .select('user_id, given_name, last_name')
              .in('user_id', adminIds);
            (admins || []).forEach(a => {
              adminNamesMap[a.user_id] = `${a.given_name || ''} ${a.last_name || ''}`.trim() || 'Admin';
            });
          }

          allSuspensions.forEach(s => {
            if (!suspensionHistoryMap[s.user_id]) suspensionHistoryMap[s.user_id] = [];
            suspensionHistoryMap[s.user_id].push({
              id: s.suspension_id,
              reason: s.reason || 'Violation of terms',
              suspended_at: s.suspended_at,
              suspended_by: s.suspended_by,
              suspended_by_name: adminNamesMap[s.suspended_by] || 'Admin',
              lifted_at: s.lifted_at,
              lifted_by: s.lifted_by,
              lifted_by_name: s.lifted_by ? (adminNamesMap[s.lifted_by] || 'Admin') : null,
              status: s.lifted_at ? 'Lifted' : 'Active'
            });

            // Populate latest active suspension info into suspensionMap
            if (!suspensionMap[s.user_id] && !s.lifted_at) {
              suspensionMap[s.user_id] = {
                suspension_reason: s.reason || 'Violation of terms',
                suspended_at: s.suspended_at,
                suspended_by: s.suspended_by,
                suspended_by_name: adminNamesMap[s.suspended_by] || 'Admin'
              };
            }
          });
        }
      } catch (histErr) {
        console.warn('[getUsers] suspension history batch fetch warning:', histErr.message);
      }
    }

    // 3. Assemble results in memory (instant 0ms)
    const usersWithDetails = users.map(u => {
      let idStatus = u.id_verified ? 'Verified' : 'Unverified';
      let rejectionReason = null;
      let idType = null;
      let idFront = null;
      let idBack = null;

      const verif = pickBestVerificationRecord(u.verifications);
      let verificationMethod = null;
      let verifiedByName = null;
      if (verif) {
        if (verif.verification_status === 'verified') idStatus = 'Verified';
        else if (verif.verification_status === 'rejected') {
          idStatus = 'Rejected';
          rejectionReason = verif.rejection_reason;
        } else if (verif.verification_status === 'pending') {
          idStatus = 'Pending';
        }
        idType = verif.id_type;
        idFront = verif.id_picture_front_url;
        idBack = verif.id_picture_back_url;
        verificationMethod = verif.verification_method || null;
        verifiedByName = verif.verified_by ? (verifierNamesMap[String(verif.verified_by)] || verifierNamesMap[verif.verified_by] || null) : null;
      }

      const isOnline = isUserOnline(u.user_id);
      const userSuspHistory = suspensionHistoryMap[u.user_id] || [];

      if (u.account_status === 'Suspended') {
        const details = suspensionMap[u.user_id];
        return {
          ...u,
          is_online: isOnline,
          online_status: isOnline ? 'Online' : 'Offline',
          id_status: idStatus,
          rejection_reason: rejectionReason,
          id_type: idType,
          id_picture_front_url: idFront,
          id_picture_back_url: idBack,
          verification_method: verificationMethod,
          verified_by_name: verifiedByName,
          suspension_reason: details?.suspension_reason || null,
          suspended_at: details?.suspended_at || null,
          suspended_by: details?.suspended_by || null,
          suspended_by_name: details?.suspended_by_name || null,
          suspension_history: userSuspHistory,
        };
      }

      return {
        ...u,
        is_online: isOnline,
        online_status: isOnline ? 'Online' : 'Offline',
        id_status: idStatus,
        rejection_reason: rejectionReason,
        id_type: idType,
        id_picture_front_url: idFront,
        id_picture_back_url: idBack,
        verification_method: verificationMethod,
        verified_by_name: verifiedByName,
        account_status: u.account_status || 'Active',
        suspension_reason: null,
        suspended_at: null,
        suspended_by: null,
        suspended_by_name: null,
        suspension_history: userSuspHistory,
      };
    });

    return res.json({
      users: usersWithDetails,
      total: count,
      page: parseInt(page),
      limit: parseInt(limit),
    });
  } catch (err) {
    console.error('[getUsers] error:', err);
    return res.status(500).json({ error: 'Failed to retrieve users.' });
  }
}

/**
 * GET /api/admin/tab-counts
 * Ultra-fast count aggregator for user management tabs.
 */
async function getTabCounts(req, res) {
  try {
    const [
      { count: activeCount },
      { count: staffCount },
      { count: residentCount },
      { count: suspendedCount },
      { count: verifCount },
      { count: rejectedCount }
    ] = await Promise.all([
      supabaseAdmin.from('users').select('user_id', { count: 'exact', head: true }),
      supabaseAdmin.from('users').select('user_id', { count: 'exact', head: true }).in('role', ['Admin', 'Caretaker', 'Dog Catcher']),
      supabaseAdmin.from('users').select('user_id', { count: 'exact', head: true }).eq('role', 'Resident'),
      supabaseAdmin.from('users').select('user_id', { count: 'exact', head: true }).eq('account_status', 'Suspended'),
      supabaseAdmin.from('verifications').select('verification_id', { count: 'exact', head: true }).in('verification_status', ['pending', 'unverified']),
      supabaseAdmin.from('verifications').select('verification_id', { count: 'exact', head: true }).eq('verification_status', 'rejected')
    ]);

    return res.json({
      active: activeCount || 0,
      staff: staffCount || 0,
      residents: residentCount || 0,
      suspended: suspendedCount || 0,
      verifications: verifCount || 0,
      rejected: rejectedCount || 0
    });
  } catch (err) {
    console.error('[getTabCounts] error:', err);
    return res.status(500).json({ error: 'Failed to fetch tab counts.' });
  }
}

/**
 * GET /api/admin/verifications
 * Retrieve list of user verification requests.
 * Can filter by status (pending, verified, rejected).
 */
async function getVerificationRequests(req, res) {
  try {
    const { status = 'pending', search, page = 1, limit = 10 } = req.query;

    // Join with users table to get name, email, etc.
    let query = supabaseAdmin
      .from('verifications')
      .select(`
        *,
        user:users!verifications_user_id_fkey(*)
      `, { count: 'exact' });

    if (status && status !== 'all') {
      if (status.includes(',')) {
        const statuses = status.split(',').map(s => s.trim()).filter(Boolean);
        query = query.in('verification_status', statuses);
      } else {
        query = query.eq('verification_status', status);
      }
    } else {
      // Default / all pending: include pending and unverified requests
      query = query.in('verification_status', ['pending', 'unverified']);
    }

    // Apply search filter if specified (searches user profile)
    if (search) {
      // Note: Filter child records in supabase requires inner joins or filtering post-fetch,
      // or we can select users and filter by verifications. Since verifications table is simple,
      // we'll filter on user fields. In standard PostgREST:
      const q = `%${search}%`;
      // We can use a raw filter or query
      query = query.or(`users.given_name.ilike.${q},users.last_name.ilike.${q},users.email.ilike.${q}`);
    }

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const from = (pageNum - 1) * limitNum;
    const to = from + limitNum - 1;
    query = query.range(from, to).order('submitted_at', { ascending: false });

    const { data, count, error } = await query;

    if (error) throw error;

    const verifierIds = [...new Set((data || []).map(r => r.verified_by).filter(Boolean))];
    let verifierNamesMap = {};
    if (verifierIds.length > 0) {
      const { data: verifiers } = await supabaseAdmin
        .from('users')
        .select('user_id, given_name, middle_name, last_name')
        .in('user_id', verifierIds);
      (verifiers || []).forEach(a => {
        verifierNamesMap[a.user_id] = formatUserFullName(a);
      });
    }

    const requests = (data || []).map(r => ({
      ...r,
      verified_by_name: r.verified_by ? (verifierNamesMap[r.verified_by] || null) : null,
    }));

    return res.json({
      requests,
      total: count,
      page: parseInt(page),
      limit: parseInt(limit),
    });
  } catch (err) {
    console.error('[getVerificationRequests] error:', err);
    return res.status(500).json({ error: 'Failed to retrieve verification requests.' });
  }
}

/**
 * POST /api/admin/verifications/:id/resolve
 * Approve or reject a user's verification request.
 */
async function resolveVerification(req, res) {
  try {
    const { id } = req.params; // verification_id
    const { action, rejection_reason } = req.body; // 'approve' or 'reject'
    const adminId = req.user.user_id;

    if (!id || !action || !['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Valid action (approve or reject) is required.' });
    }

    // 1. Fetch the verification record
    const { data: verification, error: fetchErr } = await supabaseAdmin
      .from('verifications')
      .select('*')
      .eq('verification_id', id)
      .single();

    if (fetchErr || !verification) {
      return res.status(404).json({ error: 'Verification request not found.' });
    }

    if (verification.verification_status === 'verified' && action === 'approve') {
      return res.status(400).json({ error: 'This request is already verified.' });
    }

    const status = action === 'approve' ? 'verified' : 'rejected';

    // 2. Start transaction-like updates
    // Update verification record
    const { error: updateVerifErr } = await supabaseAdmin
      .from('verifications')
      .update({
        verification_status: status,
        rejection_reason: status === 'rejected' ? (rejection_reason || 'Information mismatch') : null,
        verified_at: new Date().toISOString(),
        verified_by: adminId,
      })
      .eq('verification_id', id);

    if (updateVerifErr) throw updateVerifErr;

    // 3. Sync id_verified on the users table
    const { error: updateUserErr } = await supabaseAdmin
      .from('users')
      .update({ id_verified: status === 'verified' })
      .eq('user_id', verification.user_id);

    if (updateUserErr) throw updateUserErr;

    // 4. Trigger automatic notification to resident
    try {
      const { createNotificationHelper } = require('./notificationController');
      if (status === 'verified') {
        await createNotificationHelper({
          title: 'Account verification approved!',
          body: 'An administrator has reviewed and verified your account! You can now access all the features of the system.',
          type: 'Accounts',
          sent_by: adminId,
          recipientUserIds: [verification.user_id]
        });
      } else {
        await createNotificationHelper({
          title: 'Account verification denied!',
          body: 'An administrator has reviewed your account verification request, but it could not be approved at this time. Please review the reason for rejection and resubmit your application once the necessary details or documents are updated.',
          type: 'Accounts',
          sent_by: adminId,
          recipientUserIds: [verification.user_id]
        });
      }
    } catch (notifErr) {
      console.warn('[resolveVerification] notification trigger warning:', notifErr.message);
    }

    return res.json({
      message: `Verification request has been successfully ${status}.`,
    });


  } catch (err) {
    console.error('[resolveVerification] error:', err);
    return res.status(500).json({ error: 'Failed to resolve verification request.' });
  }
}

/**
 * POST /api/admin/verifications/user/:userId/reject
 * Rejects the latest verification for a user and unverifies their account.
 */
async function rejectUserVerification(req, res) {
  try {
    const { userId } = req.params;
    const { rejection_reason } = req.body;
    const adminId = req.user.user_id;

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }

    const { data: verification, error: fetchErr } = await supabaseAdmin
      .from('verifications')
      .select('*')
      .eq('user_id', userId)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fetchErr) throw fetchErr;

    if (!verification) {
      // Create a verification record for this user marked as rejected
      const { error: insertErr } = await supabaseAdmin
        .from('verifications')
        .insert({
          user_id: userId,
          verification_status: 'rejected',
          rejection_reason: rejection_reason || 'Information mismatch',
          submitted_at: new Date().toISOString(),
          verified_at: new Date().toISOString(),
          verified_by: adminId,
          verification_method: 'in-person',
          id_type: 'National ID'
        });

      if (insertErr) throw insertErr;
    } else {
      const { error: updateVerifErr } = await supabaseAdmin
        .from('verifications')
        .update({
          verification_status: 'rejected',
          rejection_reason: rejection_reason || 'Information mismatch',
          verified_at: new Date().toISOString(),
          verified_by: adminId,
        })
        .eq('verification_id', verification.verification_id);

      if (updateVerifErr) throw updateVerifErr;
    }

    // Also reset id_verified on the users table when rejecting
    const { error: updateUserErr } = await supabaseAdmin
      .from('users')
      .update({ id_verified: false })
      .eq('user_id', userId);

    // Send automated notification to the rejected user
    try {
      const { createNotificationHelper } = require('./notificationController');
      await createNotificationHelper({
        title: 'Account verification denied!',
        body: 'An administrator has reviewed your account verification request, but it could not be approved at this time. Please review the reason for rejection and resubmit your application once the necessary details or documents are updated.',
        type: 'Accounts',
        sent_by: adminId,
        recipientUserIds: [userId]
      });
    } catch (notifErr) {
      console.warn('[rejectUserVerification] notification trigger warning:', notifErr.message);
    }

    return res.json({ message: 'User verification has been rejected successfully.' });
  } catch (err) {
    console.error('[rejectUserVerification] error:', err);
    return res.status(500).json({ error: 'Failed to reject user verification.' });
  }
}

/**
 * POST /api/admin/verifications/user/:userId/verify
 * Approves verification for a user and sets id_verified = true.
 */
async function verifyUserVerification(req, res) {
  try {
    const { userId } = req.params;
    const adminId = req.user.user_id;

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }

    const { data: verification, error: fetchErr } = await supabaseAdmin
      .from('verifications')
      .select('*')
      .eq('user_id', userId)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fetchErr) throw fetchErr;

    if (!verification) {
      // Create a verification record for this user marked as verified
      const { error: insertErr } = await supabaseAdmin
        .from('verifications')
        .insert({
          user_id: userId,
          verification_status: 'verified',
          rejection_reason: null,
          submitted_at: new Date().toISOString(),
          verified_at: new Date().toISOString(),
          verified_by: adminId,
          verification_method: 'admin-manual',
          id_type: 'National ID'
        });

      if (insertErr) throw insertErr;
    } else {
      const { error: updateVerifErr } = await supabaseAdmin
        .from('verifications')
        .update({
          verification_status: 'verified',
          rejection_reason: null,
          verified_at: new Date().toISOString(),
          verified_by: adminId,
        })
        .eq('verification_id', verification.verification_id);

      if (updateVerifErr) throw updateVerifErr;
    }

    // Set id_verified on the users table to true
    const { error: updateUserErr } = await supabaseAdmin
      .from('users')
      .update({ id_verified: true })
      .eq('user_id', userId);

    if (updateUserErr) throw updateUserErr;

    // Send notification
    try {
      const { createNotificationHelper } = require('./notificationController');
      await createNotificationHelper({
        title: 'Account verification approved!',
        body: 'An administrator has reviewed and verified your account! You can now access all the features of the system.',
        type: 'Accounts',
        sent_by: adminId,
        recipientUserIds: [userId]
      });
    } catch (notifErr) {
      console.warn('[verifyUserVerification] notification trigger warning:', notifErr.message);
    }

    return res.json({ message: 'User account has been verified successfully.' });
  } catch (err) {
    console.error('[verifyUserVerification] error:', err);
    return res.status(500).json({ error: 'Failed to verify user account.' });
  }
}

/**
 * POST /api/admin/users/create
 * Direct user creation by admin. Accounts are pre-verified.
 */
async function createUser(req, res) {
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
      role,
      id_type,
    } = req.body;

    // Validate required fields
    if (!given_name || !last_name || !sex || !email || !password || !role || !id_type || !id_type.trim()) {
      return res.status(400).json({ error: 'First name, last name, sex, email, password, role, and valid ID are required.' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // 1. Create in Supabase auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
    });

    if (authError) {
      console.error('[createUser] authError:', authError);
      const msg = authError.message || '';
      if (msg.toLowerCase().includes('already registered') ||
        msg.toLowerCase().includes('already exists') ||
        msg.toLowerCase().includes('email address has already been registered')) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      return res.status(400).json({ error: msg || 'Failed to create user in authentication service.' });
    }

    const userId = authData.user.id;

    const isResidentRole = (role || '').trim().toLowerCase() === 'resident';

    // 2. Create profile in users table
    const { error: profileError } = await supabaseAdmin
      .from('users')
      .insert({
        user_id: userId,
        given_name,
        last_name,
        middle_name: middle_name || null,
        sex,
        email: normalizedEmail,
        phone_number: phone_number || null,
        house_number: house_number || null,
        street: street || null,
        barangay: barangay || null,
        role: role,
        email_verified: !isResidentRole, // resident created by admin requires email verification
        id_verified: true, // admin created is pre-verified for ID
      });

    if (profileError) {
      console.error('[createUser] profileError:', profileError);
      // Rollback: delete auth user if profile insertion failed
      await supabaseAdmin.auth.admin.deleteUser(userId).catch(() => {});
      return res.status(400).json({ error: profileError.message || 'Failed to save user profile.' });
    }

    // Send email verification link if account is created for a Resident
    if (isResidentRole) {
      sendWelcomePendingEmail(normalizedEmail, given_name).catch((mailErr) => {
        console.error('[createUser] Welcome verification email failed:', mailErr.message);
      });
    }

    // 3. Create a verification record for record-keeping
    const adminUserId = req.user?.user_id || req.user?.id || null;
    const { error: verificationError } = await supabaseAdmin
      .from('verifications')
      .insert({
        user_id: userId,
        id_type: id_type.trim(),
        verification_status: 'verified',
        verification_method: 'in-person', // admin added
        verified_at: new Date().toISOString(),
        verified_by: adminUserId,
      });

    if (verificationError) {
      console.warn('[createUser] verification log warning:', verificationError.message || verificationError);
    }

    return res.status(201).json({
      message: 'Account created successfully.',
      user: {
        id: userId,
        name: `${given_name} ${last_name}`,
        email: normalizedEmail,
        role,
      }
    });

  } catch (err) {
    console.error('[createUser] unhandled error:', err);
    return res.status(500).json({ error: err.message || 'Failed to create user account.' });
  }
}

/**
 * DELETE /api/admin/users/:userId
 * Delete a user account by admin.
 * Prevents admin from deleting their own account.
 */
async function deleteUser(req, res) {
  try {
    const { userId } = req.params;
    const adminId = req.user.user_id;

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }

    // Prevent admin from deleting their own account
    if (userId === adminId) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }

    // Check if user exists
    const { data: user, error: fetchErr } = await supabaseAdmin
      .from('users')
      .select('user_id, email, given_name, last_name')
      .eq('user_id', userId)
      .single();

    if (fetchErr || !user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // 1. Unlink / clean up foreign key references across dependent tables
    try {
      await supabaseAdmin.from('notifications').delete().eq('sent_by', userId);
    } catch (_) { }
    try {
      await supabaseAdmin.from('notification_recipients').delete().eq('user_id', userId);
    } catch (_) { }
    try {
      await supabaseAdmin.from('verifications').delete().eq('user_id', userId);
    } catch (_) { }
    try {
      await supabaseAdmin.from('user_suspensions').delete().eq('user_id', userId);
    } catch (_) { }
    try {
      await supabaseAdmin.from('user_suspensions').update({ suspended_by: null }).eq('suspended_by', userId);
      await supabaseAdmin.from('user_suspensions').update({ lifted_by: null }).eq('lifted_by', userId);
    } catch (_) { }
    try {
      await supabaseAdmin.from('reports').update({ resident_id: null }).eq('resident_id', userId);
      await supabaseAdmin.from('reports').update({ verified_by: null }).eq('verified_by', userId);
      await supabaseAdmin.from('reports').update({ user_id: null }).eq('user_id', userId);
    } catch (_) { }

    // 2. Delete from Supabase Auth (safely caught if auth user missing or network error)
    try {
      await supabaseAdmin.auth.admin.deleteUser(userId);
    } catch (authDeleteErr) {
      console.warn('[deleteUser] warning deleting auth user:', authDeleteErr.message || authDeleteErr);
    }

    // 3. Delete from users table
    const { error: profileDeleteErr } = await supabaseAdmin
      .from('users')
      .delete()
      .eq('user_id', userId);

    if (profileDeleteErr) throw profileDeleteErr;

    return res.json({
      message: `User ${user.given_name || ''} ${user.last_name || ''}`.trim() + ' has been deleted successfully.',
    });

  } catch (err) {
    console.error('[deleteUser] error:', err);
    return res.status(500).json({ error: err.message || 'Failed to delete user account.' });
  }
}

/**
 * GET /api/admin/stats
 * Get admin dashboard / user management stats.
 */
async function getStats(req, res) {
  try {
    const { count: totalUsers, error: err1 } = await supabaseAdmin
      .from('users')
      .select('user_id', { count: 'exact', head: true }); // Count all registered users regardless of ID status

    const { count: pendingVerifs, error: err2 } = await supabaseAdmin
      .from('verifications')
      .select('verification_id', { count: 'exact', head: true })
      .in('verification_status', ['pending', 'unverified']);

    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const { count: newUsers, error: err3 } = await supabaseAdmin
      .from('users')
      .select('user_id', { count: 'exact', head: true })
      .gte('created_at', oneWeekAgo.toISOString());

    if (err1) throw err1;
    if (err2) throw err2;
    if (err3) throw err3;

    return res.json({
      totalUsers: totalUsers || 0,
      pendingVerifications: pendingVerifs || 0,
      newUsersThisWeek: newUsers || 0,
    });
  } catch (err) {
    console.error('[getStats] error:', err);
    return res.status(500).json({ error: 'Failed to load stats.' });
  }
}

/**
 * GET /api/admin/reports
 * Retrieve list of stray animal reports.
 * Supports filtering by status, barangay, search, and pagination.
 */
async function getReports(req, res) {
  try {
    const { status, barangay, search, page = 1, limit = 10 } = req.query;

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const from = (pageNum - 1) * limitNum;
    const to = from + limitNum - 1;

    // 1. Primary query — fetch all reports without status collapsing
    let data = [];
    let count = 0;

    try {
      let query = supabaseAdmin
        .from('reports')
        .select('*', { count: 'exact' })
        .range(from, to)
        .order('submitted_at', { ascending: false });

      // Status filtering: map UI status names to DB values
      if (status) {
        const st = status.toLowerCase().trim();
        if (st === 'pending') {
          // Truly unreviewed: no incident_id and status pending/null
          query = query.or('status.eq.pending,status.is.null').is('incident_id', null);
        } else if (st === 'verified') {
          // Verified: has incident_id or non-pending/non-rejected status
          query = query.or('status.eq.verified,status.eq.in_progress,status.eq.approved,status.eq.resolved,status.eq.accomplished,status.eq.awaiting_redemption,status.eq.awaiting_adoption').not('incident_id', 'is', null);
        } else if (st === 'rejected') {
          query = query.eq('status', 'rejected');
        }
        // If 'all' or empty, no status filter
      }

      if (barangay) {
        query = query.eq('barangay', barangay);
      }

      if (search) {
        const q = `%${search}%`;
        query = query.or(`barangay.ilike.${q},animal_type.ilike.${q},report_type.ilike.${q},reason.ilike.${q}`);
      }

      const resQuery = await query;
      if (!resQuery.error && resQuery.data) {
        data = resQuery.data;
        count = resQuery.count || resQuery.data.length;
      } else {
        // Simple fallback
        const simple = await supabaseAdmin.from('reports').select('*').order('submitted_at', { ascending: false });
        data = simple.data || [];
        count = data.length;
      }
    } catch (e) {
      console.warn('[getReports] Query fallback triggered:', e.message);
      const simple = await supabaseAdmin.from('reports').select('*').order('submitted_at', { ascending: false });
      data = simple.data || [];
      count = data.length;
    }

    // Attach user profile information to each report
    const userIds = [...new Set((data || []).map(r => r.user_id).filter(Boolean))];
    let usersMap = {};
    if (userIds.length > 0) {
      const { data: usersData } = await supabaseAdmin
        .from('users')
        .select('user_id, given_name, last_name, email, phone_number')
        .in('user_id', userIds);
      (usersData || []).forEach(u => {
        usersMap[u.user_id] = u;
      });
    }

    // Map report statuses into strictly 'verified', 'pending', or 'rejected'
    const mappedReports = (data || []).map(r => {
      const st = (r.status || '').toLowerCase().trim();
      let displayStatus = 'pending';

      if (st === 'rejected') {
        displayStatus = 'rejected';
      } else if (
        st === 'verified' || st === 'approved' || st === 'in-progress' || st === 'in_progress' ||
        st === 'resolved' || st === 'accomplished' || st === 'awaiting_redemption' || st === 'awaiting_adoption' ||
        r.incident_id
      ) {
        displayStatus = 'verified';
      } else {
        displayStatus = 'pending';
      }

      return {
        ...r,
        animal_type: r.animal_type ? capitalizeFirst(r.animal_type) : 'Dog',
        report_type: r.report_type ? capitalizeFirst(r.report_type) : 'Loitering',
        color: r.color ? capitalizeFirst(r.color) : null,
        reason: r.reason ? formatCapitalizedReason(r.reason) : null,
        location_description: r.location_description ? capitalizeFirst(r.location_description) : null,
        usual_time_seen: r.usual_time_seen ? capitalizeFirst(r.usual_time_seen) : null,
        user: usersMap[r.user_id] || null,
        status: displayStatus
      };
    });

    return res.json({
      reports: mappedReports,
      total: count || mappedReports.length,
      page: pageNum,
      limit: limitNum,
    });
  } catch (err) {
    console.error('[getReports] error:', err);
    return res.json({ reports: [], total: 0, page: 1, limit: 10 });
  }
}

/**
 * POST /api/admin/reports/:id/verify
 * Mark a report status as verified.
 */
async function verifyReport(req, res) {
  try {
    const { id } = req.params;
    const adminId = req.user?.user_id;

    if (!id) {
      return res.status(400).json({ error: 'Report ID is required.' });
    }

    // Fetch current report state first to avoid duplicate operations
    const { data: currentReport, error: fetchErr } = await supabaseAdmin
      .from('reports')
      .select('status, incident_id')
      .eq('report_id', id)
      .maybeSingle();

    if (fetchErr || !currentReport) {
      return res.status(404).json({ error: 'Report not found.' });
    }

    if (currentReport.status === 'rejected') {
      return res.status(400).json({ error: 'This report has already been rejected.' });
    }

    if (currentReport.incident_id) {
      return res.status(400).json({ error: 'This report has already been verified.' });
    }

    // Safely check if adminId exists in users table to prevent FK constraint error
    let validAdminId = adminId || null;
    if (validAdminId) {
      const { data: userExists } = await supabaseAdmin
        .from('users')
        .select('user_id')
        .eq('user_id', validAdminId)
        .maybeSingle();
      if (!userExists) {
        validAdminId = null;
      }
    }

    // 1. Create a corresponding incident record in DB
    const { data: incident, error: incidentError } = await supabaseAdmin
      .from('incidents')
      .insert({
        status: 'in-progress',
        verified_by: validAdminId,
        verified_at: new Date().toISOString()
      })
      .select()
      .single();

    if (incidentError) {
      console.error('[verifyReport] failed to create incident:', incidentError);
      throw incidentError;
    }

    // 2. Link the report to the incident and update status to verified
    let { data: report, error: reportError } = await supabaseAdmin
      .from('reports')
      .update({
        incident_id: incident.incident_id,
        status: 'verified'
      })
      .eq('report_id', id)
      .select()
      .maybeSingle();

    if (reportError) {
      // Fallback if status enum constraint triggers: update incident_id only
      const retryRes = await supabaseAdmin
        .from('reports')
        .update({
          incident_id: incident.incident_id
        })
        .eq('report_id', id)
        .select()
        .maybeSingle();

      if (retryRes.error) {
        // Rollback incident creation
        await supabaseAdmin.from('incidents').delete().eq('incident_id', incident.incident_id);
        console.error('[verifyReport] failed to update report:', retryRes.error);
        throw retryRes.error;
      }
      report = retryRes.data;
    }

    // Trigger notification to resident submitter
    try {
      const { createNotificationHelper } = require('./notificationController');
      if (report && report.user_id) {
        const reportShortId = `#${String(id).slice(0, 8).toUpperCase()}`;
        const incShortId = `#${String(incident.incident_id).slice(0, 8).toUpperCase()}`;
        await createNotificationHelper({
          title: `Status Update on Report ${reportShortId} - In-progress`,
          body: `An admin has reviewed and verified your submission. It has an incident ID of ${incShortId} and is queued for animal control. Thank you for helping keep the community safe!`,
          type: 'Incidents',
          sent_by: validAdminId,
          recipientUserIds: [report.user_id]
        });
      }
    } catch (notifErr) {
      console.warn('[verifyReport] notification trigger warning:', notifErr.message);
    }

    return res.json({
      message: 'Report verified successfully.',
      report: {
        ...report,
        status: 'verified'
      },
    });
  } catch (err) {
    console.error('[verifyReport] error:', err);
    return res.status(500).json({ error: err.message || 'Failed to verify report.' });
  }
}

/**
 * POST /api/admin/reports/:id/reject
 * Mark a report status as rejected.
 */
async function rejectReport(req, res) {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ error: 'Report ID is required.' });
    }

    const { data, error } = await supabaseAdmin
      .from('reports')
      .update({ status: 'rejected' })
      .eq('report_id', id)
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return res.status(404).json({ error: 'Report not found.' });
    }

    // Trigger notification to resident submitter
    try {
      const { createNotificationHelper } = require('./notificationController');
      if (data && data.user_id) {
        const reportShortId = `#${String(id).slice(0, 8).toUpperCase()}`;
        await createNotificationHelper({
          title: `Status Update on Report ${reportShortId} - Rejected`,
          body: `There was an issue with your report so the administrator could not verify it. We are sorry for the inconvenience. Still, thank you for using our system.`,
          type: 'Incidents',
          sent_by: req.user?.user_id || null,
          recipientUserIds: [data.user_id]
        });
      }
    } catch (notifErr) {
      console.warn('[rejectReport] notification trigger warning:', notifErr.message);
    }

    return res.json({
      message: 'Report rejected successfully.',
      report: data,
    });

  } catch (err) {
    console.error('[rejectReport] error:', err);
    return res.status(500).json({ error: 'Failed to reject report.' });
  }
}

/**
 * POST /api/admin/users/:userId/suspend
 * Suspend a resident user account with a reason.
 */
async function suspendUser(req, res) {
  try {
    const { userId } = req.params;
    const { reason } = req.body;
    const adminId = req.user.user_id;

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }

    if (!reason || !reason.trim()) {
      return res.status(400).json({ error: 'Suspension reason is required.' });
    }

    const trimmedReason = reason.trim();

    // 1. Fetch user
    const { data: user, error: fetchErr } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (fetchErr || !user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const roleLower = (user.role || '').toLowerCase();
    if (roleLower === 'admin' || roleLower === 'administrator') {
      return res.status(400).json({ error: 'Admin accounts cannot be suspended.' });
    }

    if (user.account_status === 'Suspended') {
      return res.status(400).json({ error: 'This resident account is already suspended.' });
    }

    // 2. Update account status
    const { error: updateErr } = await supabaseAdmin
      .from('users')
      .update({ account_status: 'Suspended' })
      .eq('user_id', userId);

    if (updateErr) throw updateErr;

    // 3. Record in user_suspensions table
    try {
      const { error: recordErr } = await supabaseAdmin
        .from('user_suspensions')
        .insert({
          user_id: userId,
          reason: trimmedReason,
          suspended_by: adminId,
          suspended_at: new Date().toISOString()
        });
      if (recordErr) {
        console.warn('[suspendUser] user_suspensions insert warning:', recordErr.message);
      }
    } catch (recErr) {
      console.warn('[suspendUser] user_suspensions insert exception:', recErr.message);
    }

    // 4. Send automated suspension notification
    try {
      const { createNotificationHelper } = require('./notificationController');
      await createNotificationHelper({
        title: 'Account Suspended',
        body: `Your imPAWnd account has been suspended. Reason: ${trimmedReason}. You are currently unable to submit stray animal reports. Please check your profile for your current account status.`,
        type: 'Accounts',
        sent_by: adminId,
        recipientUserIds: [userId]
      });
    } catch (notifErr) {
      console.warn('[suspendUser] notification trigger warning:', notifErr.message);
    }

    return res.json({
      success: true,
      message: `Resident ${user.given_name} ${user.last_name} has been suspended.`,
      account_status: 'Suspended'
    });
  } catch (err) {
    console.error('[suspendUser] error:', err);
    return res.status(500).json({ error: 'Failed to suspend resident account.' });
  }
}

/**
 * POST /api/admin/users/:userId/unsuspend
 * Restore a suspended resident user account back to Active.
 */
async function unsuspendUser(req, res) {
  try {
    const { userId } = req.params;
    const adminId = req.user.user_id;

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }

    // 1. Fetch user
    const { data: user, error: fetchErr } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (fetchErr || !user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (user.account_status !== 'Suspended') {
      return res.status(400).json({ error: 'This resident account is not currently suspended.' });
    }

    // 2. Update account status back to Active
    const { error: updateErr } = await supabaseAdmin
      .from('users')
      .update({ account_status: 'Active' })
      .eq('user_id', userId);

    if (updateErr) throw updateErr;

    // 3. Update user_suspensions table with lifted_at and lifted_by
    try {
      const { error: liftErr } = await supabaseAdmin
        .from('user_suspensions')
        .update({
          lifted_at: new Date().toISOString(),
          lifted_by: adminId
        })
        .eq('user_id', userId)
        .is('lifted_at', null);
      if (liftErr) {
        console.warn('[unsuspendUser] user_suspensions update warning:', liftErr.message);
      }
    } catch (liftEx) {
      console.warn('[unsuspendUser] user_suspensions update exception:', liftEx.message);
    }

    // 4. Send automated restoration notification
    try {
      const { createNotificationHelper } = require('./notificationController');
      const targetUserId = user.user_id || userId;
      await createNotificationHelper({
        title: 'Account Restored',
        body: 'Your imPAWnd account has been restored. You can now submit stray animal reports again.',
        type: 'Accounts',
        sent_by: adminId,
        recipientUserIds: [targetUserId]
      });
    } catch (notifErr) {
      console.warn('[unsuspendUser] notification trigger warning:', notifErr.message);
    }

    return res.json({
      success: true,
      message: `Resident ${user.given_name} ${user.last_name} account restored to Active.`,
      account_status: 'Active'
    });
  } catch (err) {
    console.error('[unsuspendUser] error:', err);
    return res.status(500).json({ error: 'Failed to restore resident account.' });
  }
}

/**
 * GET /api/admin/users/:userId/suspension-history
 * Retrieve full suspension history list for a resident user.
 */
async function getUserSuspensionHistory(req, res) {
  try {
    const { userId } = req.params;
    if (!userId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }

    const { data: records, error } = await supabaseAdmin
      .from('user_suspensions')
      .select('*')
      .eq('user_id', userId)
      .order('suspended_at', { ascending: false });

    if (error) throw error;

    const list = records || [];
    const adminIds = [...new Set(list.map(s => s.suspended_by).concat(list.map(s => s.lifted_by)).filter(Boolean))];
    let adminNamesMap = {};
    if (adminIds.length > 0) {
      const { data: admins } = await supabaseAdmin
        .from('users')
        .select('user_id, given_name, last_name')
        .in('user_id', adminIds);
      (admins || []).forEach(a => {
        adminNamesMap[a.user_id] = `${a.given_name || ''} ${a.last_name || ''}`.trim() || 'Admin';
      });
    }

    const history = list.map(s => ({
      id: s.suspension_id,
      reason: s.reason || 'Violation of terms',
      suspended_at: s.suspended_at,
      suspended_by: s.suspended_by,
      suspended_by_name: adminNamesMap[s.suspended_by] || 'Admin',
      lifted_at: s.lifted_at,
      lifted_by: s.lifted_by,
      lifted_by_name: s.lifted_by ? (adminNamesMap[s.lifted_by] || 'Admin') : null,
      status: s.lifted_at ? 'Lifted' : 'Active'
    }));

    return res.json({ history });
  } catch (err) {
    console.error('[getUserSuspensionHistory] error:', err);
    return res.status(500).json({ error: 'Failed to retrieve suspension history.' });
  }
}

module.exports = {
  getUsers,
  getTabCounts,
  getVerificationRequests,
  resolveVerification,
  createUser,
  getStats,
  rejectUserVerification,
  verifyUserVerification,
  deleteUser,
  getReports,
  verifyReport,
  rejectReport,
  suspendUser,
  unsuspendUser,
  getSuspensionDetailsForUser,
  getUserSuspensionHistory,
};
