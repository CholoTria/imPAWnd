const { supabaseAdmin } = require('../config/supabaseAdmin');
const { uploadAnimalProfileImage } = require('../services/cloudinaryService');

/**
 * Reusable helper to create a notification and assign recipients.
 */
async function createNotificationHelper({ title, body, type, image_url = null, sent_by = null, recipientUserIds = null, targetRoles = null }) {
  try {
    if (!title || !body || !type) return null;

    // 1. Create notification record
    const { data: notif, error: notifErr } = await supabaseAdmin
      .from('notifications')
      .insert([{
        title,
        body,
        image_url: image_url || null,
        type,
        sent_by: sent_by || null,
        sent_at: new Date().toISOString()
      }])
      .select()
      .maybeSingle();

    if (notifErr || !notif) {
      console.error('[createNotificationHelper] Error inserting notification:', notifErr);
      return null;
    }

    // 2. Resolve recipient user IDs
    let targetIds = [];
    if (Array.isArray(recipientUserIds) && recipientUserIds.length > 0) {
      targetIds = recipientUserIds;
    } else if (Array.isArray(targetRoles) && targetRoles.length > 0) {
      const { data: matchedUsers } = await supabaseAdmin
        .from('users')
        .select('user_id, role');
      targetIds = (matchedUsers || [])
        .filter(u => {
          const r = (u.role || '').toLowerCase();
          return targetRoles.some(tr => tr.toLowerCase() === r);
        })
        .map(u => u.user_id);
    } else {
      // Default: recipient is all users
      const { data: allUsers } = await supabaseAdmin.from('users').select('user_id');
      targetIds = (allUsers || []).map(u => u.user_id);
    }

    targetIds = [...new Set(targetIds.filter(Boolean))];

    // 3. Create recipient entries if target users exist
    if (targetIds.length > 0) {
      const recipientRows = targetIds.map(uid => ({
        notification_id: notif.notification_id,
        user_id: uid,
        read_at: null
      }));

      const { error: recErr } = await supabaseAdmin
        .from('notification_recipients')
        .insert(recipientRows);

      if (recErr) {
        console.error('[createNotificationHelper] Error inserting recipients:', recErr);
      }
    }

    return notif;
  } catch (err) {
    console.error('[createNotificationHelper] Exception:', err);
    return null;
  }
}

/**
 * GET /api/notifications/admin
 * Retrieve notifications feed for Admin, including unread counts per tab.
 */
async function getAdminNotifications(req, res) {
  try {
    const userId = req.user?.user_id;

    // Fetch latest 100 notifications ordered latest first
    const { data: notifs, error: notifErr } = await supabaseAdmin
      .from('notifications')
      .select('*')
      .order('sent_at', { ascending: false })
      .limit(100);

    if (notifErr) throw notifErr;

    // Map of content keys & notification IDs marked read for this user
    let userReadIds = new Set();
    let userReadContent = new Set();

    if (userId) {
      const { data: recs } = await supabaseAdmin
        .from('notification_recipients')
        .select('notification_id, read_at, notifications(title, body)')
        .eq('user_id', userId);

      (recs || []).forEach(r => {
        if (r.read_at) {
          userReadIds.add(String(r.notification_id));
        }
      });
    }

    // Filter out custom notifications sent by admin from the system alert feed AND resident-specific/caretaker notifications
    const systemAlerts = (notifs || []).filter(n => {
      if (!n) return false;
      if (n.sent_by || n.type === 'Events' || n.type === 'My Updates' || n.type === 'Caretaker Notifs') return false;
      const titleLower = (n.title || '').toLowerCase();
      const bodyLower = (n.body || '').toLowerCase();
      if (titleLower.includes('status update') || bodyLower.includes('status update') || titleLower.includes('status report') || bodyLower.includes('status report')) return false;
      if (titleLower.includes('awaiting redemption') || bodyLower.includes('awaiting redemption')) return false;
      if (titleLower.includes('awaiting adoption') || bodyLower.includes('awaiting adoption')) return false;
      if (titleLower.includes('has been impounded') || bodyLower.includes('has been impounded')) return false;
      if (titleLower.includes('impounding cancelled') || bodyLower.includes('impounding cancelled') || titleLower.includes('mistook') || bodyLower.includes('mistook')) return false;
      if (titleLower.includes('your report') || bodyLower.includes('your report')) return false;
      if (titleLower.includes('congratulations') || bodyLower.includes('congratulations')) return false;
      if (titleLower.includes('closed reports submission') || bodyLower.includes('closed the report submission')) return false;
      if (titleLower.includes('reports submission is now open') || bodyLower.includes('reports submission is now open')) return false;
      if (titleLower.includes('reports submission closed') || bodyLower.includes('pound capacity is near its maximum')) return false;
      return true;
    });

    // Deduplicate notifications by ID only, allow multiple notifications with same content
    const seenIds = new Set();
    const items = [];

    systemAlerts.forEach(n => {
      if (!n || !n.notification_id) return;
      const idKey = String(n.notification_id);

      if (seenIds.has(idKey)) return;
      seenIds.add(idKey);

      const isRead = userReadIds.has(idKey);
      const isUnread = !isRead;
      items.push({
        ...n,
        id: n.notification_id,
        read_at: isRead ? new Date().toISOString() : null,
        unread: isUnread
      });
    });




    // Compute unread count per category
    let accountsUnread = 0;
    let incidentsUnread = 0;
    let poundUnread = 0;

    items.forEach(item => {
      if (item.unread) {
        const t = (item.type || '').toLowerCase();
        if (t === 'accounts') accountsUnread++;
        else if (t === 'incidents') incidentsUnread++;
        else if (t === 'pound updates' || t === 'pound') poundUnread++;
      }
    });

    return res.json({
      success: true,
      notifications: items,
      unreadCounts: {
        accounts: accountsUnread,
        incidents: incidentsUnread,
        pound: poundUnread
      }
    });
  } catch (err) {
    console.error('[getAdminNotifications] error:', err);
    return res.status(500).json({ error: 'Failed to retrieve notifications.' });
  }
}

/**
 * POST /api/notifications/mark-read
 * Mark all notifications as read for current user.
 */
async function markAllRead(req, res) {
  try {
    const userId = req.user?.user_id;
    if (userId) {
      await supabaseAdmin
        .from('notification_recipients')
        .update({ read_at: new Date().toISOString() })
        .eq('user_id', userId)
        .is('read_at', null);
    }

    return res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (err) {
    console.error('[markAllRead] error:', err);
    return res.status(500).json({ error: 'Failed to mark notifications as read.' });
  }
}

/**
 * POST /api/notifications/send-custom
 * Compose and send a manual custom notification ("General Updates" or "Events").
 */
async function sendCustomNotification(req, res) {
  try {
    const { title, body, type, image_url, image_base64 } = req.body;
    const adminId = req.user?.user_id;

    if (!title || !body) {
      return res.status(400).json({ error: 'Title and body are required.' });
    }

    // Enforce type mapping strictly compatible with notifications_type_check DB constraint:
    // Allowed enum values: 'Accounts', 'Incidents', 'Pound Updates', 'My Updates', 'Events', 'Caretaker Notifs'
    let notifType = 'My Updates';
    if (type && type.toLowerCase() === 'events') {
      notifType = 'Events';
    }

    // Note: An admin can ONLY attach a photo if the announcement is an Event (not General Updates)
    if (notifType !== 'Events' && (image_base64 || image_url)) {
      return res.status(400).json({ error: 'Photos can only be attached to Events announcements, not General Updates.' });
    }

    let finalImageUrl = image_url || null;
    if (image_base64 && notifType === 'Events') {
      try {
        const { uploadEventImage } = require('../services/cloudinaryService');
        finalImageUrl = await uploadEventImage(image_base64);
      } catch (uploadErr) {
        console.warn('[sendCustomNotification] Cloudinary event image upload warning:', uploadErr.message);
      }
    }


    // Fetch resident user IDs to receive custom notification
    const { data: residents } = await supabaseAdmin
      .from('users')
      .select('user_id, role');

    const residentUserIds = (residents || [])
      .filter(u => {
        const r = (u.role || '').toLowerCase();
        return r === 'resident' || r === 'user' || !u.role;
      })
      .map(u => u.user_id);

    // Validate adminId exists in users table before setting sent_by FK
    let validAdminId = adminId || null;
    if (validAdminId) {
      const { data: adminUser } = await supabaseAdmin
        .from('users')
        .select('user_id')
        .eq('user_id', validAdminId)
        .maybeSingle();
      if (!adminUser) validAdminId = null;
    }

    const notif = await createNotificationHelper({
      title: title.trim(),
      body: body.trim(),
      type: notifType,
      image_url: finalImageUrl,
      sent_by: validAdminId,
      recipientUserIds: residentUserIds.length > 0 ? residentUserIds : null
    });

    if (!notif) {
      return res.status(500).json({ error: 'Failed to insert custom notification record.' });
    }

    return res.json({
      success: true,
      message: 'Custom notification sent successfully.',
      notification: notif
    });
  } catch (err) {
    console.error('[sendCustomNotification] error:', err);
    return res.status(500).json({ error: err.message || 'Failed to send custom notification.' });
  }
}


/**
 * GET /api/notifications/sent
 * Retrieve list of custom notifications sent by admins.
 */
async function getSentCustomNotifications(req, res) {
  try {
    const { data: sentNotifs, error } = await supabaseAdmin
      .from('notifications')
      .select('*')
      .not('sent_by', 'is', null)
      .order('sent_at', { ascending: false });

    if (error) throw error;

    // Filter strictly to notifications created via the Custom Announcement feature
    const items = (sentNotifs || []).filter(n => {
      if (!n || !n.sent_by) return false;

      const typeStr = (n.type || '').toLowerCase();
      // Exclude automated system notification categories
      if (['accounts', 'incidents', 'pound updates', 'pound', 'caretaker notifs'].includes(typeStr)) {
        return false;
      }

      const titleLower = (n.title || '').toLowerCase();
      const bodyLower = (n.body || '').toLowerCase();

      // Exclude automated system updates
      if (titleLower.includes('your report') || bodyLower.includes('your report')) return false;
      if (titleLower.includes('congratulations') || bodyLower.includes('congratulations')) return false;
      if (titleLower.includes('account verification') || bodyLower.includes('account verification')) return false;
      if (titleLower.includes('account verified') || bodyLower.includes('account verified')) return false;
      if (titleLower.includes('status update') || bodyLower.includes('status update')) return false;
      if (titleLower.includes('operation') || bodyLower.includes('operation')) return false;

      return true;
    });

    return res.json({
      success: true,
      notifications: items
    });
  } catch (err) {
    console.error('[getSentCustomNotifications] error:', err);
    return res.status(500).json({ error: 'Failed to retrieve sent custom notifications.' });
  }
}



/**
 * GET /api/notifications/resident
 * Retrieve notifications feed for authenticated resident user, with unread counts.
 */
async function getResidentNotifications(req, res) {
  try {
    const userId = req.user?.user_id;
    if (!userId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }

    // Fetch recipient entries for logged-in user joined with notification data (latest 100)
    const { data: recs, error: recErr } = await supabaseAdmin
      .from('notification_recipients')
      .select(`
        notification_id,
        read_at,
        notifications (*)
      `)
      .eq('user_id', userId)
      .order('notification_id', { ascending: false })
      .limit(100);

    if (recErr) throw recErr;

    const isCaretaker = (req.user?.role || '').toLowerCase().includes('caretaker');

    // Sort recipient rows by notification sent_at descending and deduplicate by notification_id
    const sortedRecs = (recs || []).filter(r => r && r.notifications).sort((a, b) => {
      const timeA = new Date(a.notifications.sent_at || 0).getTime();
      const timeB = new Date(b.notifications.sent_at || 0).getTime();
      return timeB - timeA;
    });

    // Filter out notifications that were sent before this user account was created.
    // This prevents "ghost" notifications from appearing if Supabase reuses the UUID for a deleted account with the same email.
    const userCreatedAt = req.user?.created_at ? new Date(req.user.created_at).getTime() : 0;
    const validRecs = sortedRecs.filter(r => {
      if (!userCreatedAt || isNaN(userCreatedAt)) return true;
      const sentAt = new Date(r.notifications.sent_at || 0).getTime();
      return (sentAt + 60000) >= userCreatedAt; // allow 1 minute buffer for server clock drift
    });

    const groupedMap = new Map();

    validRecs.forEach(r => {
      const n = r.notifications;
      if (!n) return;
      const key = String(n.notification_id);

      if (!groupedMap.has(key)) {
        groupedMap.set(key, {
          notification: n,
          read_at: r.read_at,
          allNotifIds: [n.notification_id]
        });
      }
    });

    let items = [];
    groupedMap.forEach((entry) => {
      const n = entry.notification;
      const isUnread = entry.read_at === null || entry.read_at === undefined;
      const typeLower = (n.type || '').toLowerCase();
      const isEvent = typeLower === 'events' || typeLower === 'vaccination';

      items.push({
        id: n.notification_id,
        notification_id: n.notification_id,
        all_ids: entry.allNotifIds,
        title: n.title,
        body: n.body,
        description: n.body,
        image_url: n.image_url,
        type: n.type,
        sent_at: n.sent_at,
        sent_by: n.sent_by,
        read_at: entry.read_at,
        unread: isUnread,
        category: isEvent ? 'Events' : 'My Updates'
      });
    });

    if (isCaretaker) {
      items = items.filter(item => {
        const title = (item.title || '').toLowerCase();
        const body = (item.body || item.description || '').toLowerCase();
        const type = (item.type || '').toLowerCase();

        const isAwaitingRedemption = title.includes('awaiting redemption') || body.includes('awaiting redemption');
        const isAwaitingAdoption = title.includes('awaiting adoption') || body.includes('awaiting adoption');
        const isCaretakerNotifType = type === 'caretaker notifs' && (title.includes('redemption') || title.includes('adoption') || body.includes('redemption') || body.includes('adoption'));

        return isAwaitingRedemption || isAwaitingAdoption || isCaretakerNotifType;
      });
    }

    items.sort((a, b) => new Date(b.sent_at) - new Date(a.sent_at));

    const myUpdatesUnread = items.filter(n => n.category === 'My Updates' && n.unread).length;
    const eventsUnread = items.filter(n => n.category === 'Events' && n.unread).length;
    const totalUnread = items.filter(n => n.unread).length;

    return res.json({
      success: true,
      notifications: items,
      unreadCounts: {
        all: totalUnread,
        myUpdates: myUpdatesUnread,
        events: eventsUnread
      }
    });
  } catch (err) {
    console.error('[getResidentNotifications] error:', err);
    return res.status(500).json({ error: 'Failed to retrieve resident notifications.' });
  }
}

/**
 * POST /api/notifications/:id/read
 * Mark a single notification (and any identical content notifications) as read for the logged-in user.
 */
async function markNotificationRead(req, res) {
  try {
    const userId = req.user?.user_id;
    const { id } = req.params;

    if (userId && id) {
      const now = new Date().toISOString();

      // Upsert recipient row for target notification_id so read state persists reliably
      const { data: existingRec } = await supabaseAdmin
        .from('notification_recipients')
        .select('recipient_id')
        .eq('user_id', userId)
        .eq('notification_id', id)
        .maybeSingle();

      if (existingRec) {
        await supabaseAdmin
          .from('notification_recipients')
          .update({ read_at: now })
          .eq('recipient_id', existingRec.recipient_id);
      } else {
        await supabaseAdmin
          .from('notification_recipients')
          .insert({
            user_id: userId,
            notification_id: id,
            read_at: now
          });
      }

      // Fetch title and body to also mark duplicate content items as read
      const { data: targetNotif } = await supabaseAdmin
        .from('notifications')
        .select('title, body')
        .eq('notification_id', id)
        .maybeSingle();

      if (targetNotif && targetNotif.title && targetNotif.body) {
        const { data: matchingNotifs } = await supabaseAdmin
          .from('notifications')
          .select('notification_id')
          .eq('title', targetNotif.title)
          .eq('body', targetNotif.body);

        if (matchingNotifs && matchingNotifs.length > 0) {
          const matchIds = matchingNotifs.map(m => m.notification_id);
          for (const mId of matchIds) {
            const { data: mRec } = await supabaseAdmin
              .from('notification_recipients')
              .select('recipient_id')
              .eq('user_id', userId)
              .eq('notification_id', mId)
              .maybeSingle();

            if (mRec) {
              await supabaseAdmin
                .from('notification_recipients')
                .update({ read_at: now })
                .eq('recipient_id', mRec.recipient_id);
            } else {
              await supabaseAdmin
                .from('notification_recipients')
                .insert({ user_id: userId, notification_id: mId, read_at: now });
            }
          }
        }
      }
    }

    return res.json({ success: true });
  } catch (err) {
    console.error('[markNotificationRead] error:', err);
    return res.status(500).json({ error: 'Failed to mark notification as read.' });
  }
}



module.exports = {
  createNotificationHelper,
  getAdminNotifications,
  getResidentNotifications,
  markAllRead,
  markNotificationRead,
  sendCustomNotification,
  getSentCustomNotifications
};

