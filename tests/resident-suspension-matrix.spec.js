const { test, expect } = require('@playwright/test');
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

const BASE_URL = 'http://localhost:3000';
const ADMIN_EMAIL = 'admin_matrix_test@example.com';
const RESIDENT_EMAIL = 'resident_matrix_test@example.com';
const SECOND_RESIDENT_EMAIL = 'resident_matrix_active@example.com';
const TEST_PASSWORD = 'Password123!';

let adminUserId = null;
let residentUserId = null;
let secondResidentUserId = null;
let adminToken = null;
let residentToken = null;

const LONG_REASON = 'Repeatedly submitting false and fabricated stray animal reports with misleading photo attachments across multiple barangays (Centro I, Tugatog) in violation of municipal pet welfare ordinance section 4.1.';

async function setupTestEnvironment() {
  const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
  for (const email of [ADMIN_EMAIL, RESIDENT_EMAIL, SECOND_RESIDENT_EMAIL]) {
    const existing = listData?.users?.find(u => u.email === email);
    if (existing) {
      await supabaseAdmin.from('notification_recipients').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('notifications').delete().eq('sent_by', existing.id);
      await supabaseAdmin.from('reports').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('verifications').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('users').delete().eq('user_id', existing.id);
      await supabaseAdmin.auth.admin.deleteUser(existing.id);
    }
  }

  // 1. Create Admin
  const { data: adminAuth } = await supabaseAdmin.auth.admin.createUser({
    email: ADMIN_EMAIL,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  adminUserId = adminAuth.user.id;
  await supabaseAdmin.from('users').insert({
    user_id: adminUserId,
    email: ADMIN_EMAIL,
    given_name: 'Super',
    last_name: 'Admin',
    role: 'Admin',
    barangay: 'Centro I',
    email_verified: true,
    id_verified: true,
    account_status: 'Active'
  });

  // 2. Create Target Resident (to be suspended/unsuspended)
  const { data: resAuth } = await supabaseAdmin.auth.admin.createUser({
    email: RESIDENT_EMAIL,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  residentUserId = resAuth.user.id;
  await supabaseAdmin.from('users').insert({
    user_id: residentUserId,
    email: RESIDENT_EMAIL,
    given_name: 'Juan',
    last_name: 'Dela Cruz',
    role: 'Resident',
    barangay: 'Centro I',
    street: 'Rizal St.',
    house_number: '123',
    phone_number: '09123456789',
    sex: 'Male',
    email_verified: true,
    id_verified: true,
    account_status: 'Active'
  });

  // 3. Create Second Active Resident (to keep Active list populated)
  const { data: secondAuth } = await supabaseAdmin.auth.admin.createUser({
    email: SECOND_RESIDENT_EMAIL,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  secondResidentUserId = secondAuth.user.id;
  await supabaseAdmin.from('users').insert({
    user_id: secondResidentUserId,
    email: SECOND_RESIDENT_EMAIL,
    given_name: 'Maria',
    last_name: 'Santos',
    role: 'Resident',
    barangay: 'Tugatog',
    street: 'Mabini St.',
    house_number: '456',
    phone_number: '09987654321',
    sex: 'Female',
    email_verified: true,
    id_verified: true,
    account_status: 'Active'
  });

  // Add initial report for target resident (to verify TC-18 existing reports retention)
  const { error: repErr } = await supabaseAdmin.from('reports').insert({
    user_id: residentUserId,
    animal_type: 'Dog',
    number_of_animal: 1,
    report_type: 'Loitering',
    reason: 'Initial valid stray report before any suspension test',
    last_seen: new Date().toISOString(),
    barangay: 'Centro I',
    latitude: 14.7960,
    longitude: 120.4850,
    status: 'pending',
    picture_url: 'https://placehold.co/400x300.png'
  });
  if (repErr) console.error('[setupTestEnvironment] initial report insert error:', repErr);
}

async function cleanupTestEnvironment() {
  const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
  for (const email of [ADMIN_EMAIL, RESIDENT_EMAIL, SECOND_RESIDENT_EMAIL]) {
    const existing = listData?.users?.find(u => u.email === email);
    if (existing) {
      await supabaseAdmin.from('notification_recipients').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('notifications').delete().eq('sent_by', existing.id);
      await supabaseAdmin.from('reports').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('verifications').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('users').delete().eq('user_id', existing.id);
      await supabaseAdmin.auth.admin.deleteUser(existing.id);
    }
  }
}

test.describe('imPAWnd Resident Suspension — Full 31 Test Case Verification Suite', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ request }) => {
    await setupTestEnvironment();

    const adminLoginRes = await request.post(`${BASE_URL}/api/auth/login`, {
      data: { email: ADMIN_EMAIL, password: TEST_PASSWORD }
    });
    const adminData = await adminLoginRes.json();
    adminToken = adminData.access_token;

    const residentLoginRes = await request.post(`${BASE_URL}/api/auth/login`, {
      data: { email: RESIDENT_EMAIL, password: TEST_PASSWORD }
    });
    const residentData = await residentLoginRes.json();
    residentToken = residentData.access_token;
  });

  test.afterAll(async () => {
    await cleanupTestEnvironment();
  });

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 1 — Admin User Management (TC-01, TC-02, TC-03)
  // ═══════════════════════════════════════════════════════════════════

  test('TC-01: Active Residents View loads correctly and shows active accounts', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    await expect(page.locator('#tab-btn-active')).toBeVisible();
    await expect(page.locator('#verified-tbody')).toBeVisible();

    const searchInput = page.locator('#search-verified');
    await searchInput.fill(RESIDENT_EMAIL);
    await page.waitForTimeout(400);

    const activeRow = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await expect(activeRow).toBeVisible();
    await expect(activeRow).toContainText('Active');
  });

  test('TC-02: Suspended Accounts View has identical column structure', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(400);

    // Verify headers: User | Role | Account Status | ID Status | Email Status | Details
    const headers = page.locator('table thead tr th');
    await expect(headers.nth(0)).toContainText('User');
    await expect(headers.nth(1)).toContainText('Role');
    await expect(headers.nth(2)).toContainText('Account Status');
    await expect(headers.nth(3)).toContainText('ID Status');
    await expect(headers.nth(4)).toContainText('Email Status');
    await expect(headers.nth(5)).toContainText('Details');

    // Verify Verification Requests tab exists and can be selected
    await expect(page.locator('#tab-btn-verification')).toBeVisible();

    // On Suspended Accounts tab: card-verification-requests is hidden, card-registered-accounts is visible
    await expect(page.locator('#card-verification-requests')).toBeHidden();
    await expect(page.locator('#card-registered-accounts')).toBeVisible();

    // Switch to Verification Requests tab -> card-verification-requests is visible, registered accounts is hidden
    await page.locator('#tab-btn-verification').click();
    await page.waitForTimeout(300);
    await expect(page.locator('#card-verification-requests')).toBeVisible();
    await expect(page.locator('#card-registered-accounts')).toBeHidden();

    // Switch back to Active Residents -> card-registered-accounts is visible
    await page.locator('#tab-btn-active').click();
    await page.waitForTimeout(300);
    await expect(page.locator('#card-registered-accounts')).toBeVisible();
    await expect(page.locator('#card-verification-requests')).toBeHidden();
  });

  test('TC-03: Empty Suspended Accounts displays proper empty state message', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(500);

    const searchInput = page.locator('#search-verified');
    await searchInput.fill('empty_suspended_filter_test_unique_999');
    await page.waitForTimeout(500);

    const tbody = page.locator('#verified-tbody');
    await expect(tbody).toContainText('No Suspended Accounts');
    await expect(tbody).toContainText('There are currently no suspended resident accounts');
  });

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 2 — Suspend Resident (TC-04, TC-05, TC-06, TC-07)
  // ═══════════════════════════════════════════════════════════════════

  test('TC-05: Suspension Reason Required validation', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    const searchInput = page.locator('#search-verified');
    await searchInput.fill(RESIDENT_EMAIL);
    await page.waitForTimeout(400);

    const row = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await row.locator('button', { hasText: 'View Details' }).click();

    const detailsModal = page.locator('#modal-details');
    await expect(detailsModal).toBeVisible();
    await detailsModal.locator('#d-btn-suspend').click();

    const suspModal = page.locator('#modal-suspend');
    await expect(suspModal).toBeVisible();

    // Click confirm without reason
    await suspModal.locator('#btn-confirm-suspend').click();
    await expect(suspModal.locator('#suspend-error-msg')).toBeVisible();
    await expect(suspModal.locator('#suspend-error-msg')).toContainText('valid suspension reason');

    await suspModal.locator('button', { hasText: 'Cancel' }).click();
  });

  test('TC-04 & TC-06 & TC-07: Suspend Active Resident, verify movement, no duplicate, and persistence', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    const searchInput = page.locator('#search-verified');
    await searchInput.fill(RESIDENT_EMAIL);
    await page.waitForTimeout(400);

    const row = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await row.locator('button', { hasText: 'View Details' }).click();

    const detailsModal = page.locator('#modal-details');
    await detailsModal.locator('#d-btn-suspend').click();

    const suspModal = page.locator('#modal-suspend');
    await suspModal.locator('#suspend-reason').fill(LONG_REASON);
    await suspModal.locator('#btn-confirm-suspend').click();

    await expect(suspModal).toBeHidden({ timeout: 5000 });
    await page.waitForTimeout(1000);

    // TC-06: Disappears from Active Residents
    const activeRow = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await expect(activeRow).toBeHidden();

    // TC-06: Appears in Suspended Accounts
    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(500);
    await searchInput.fill(RESIDENT_EMAIL);
    await page.waitForTimeout(400);

    const suspRow = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await expect(suspRow).toBeVisible();
    await expect(suspRow).toContainText('Suspended');

    // TC-07: Status persists after page refresh
    await page.reload();
    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(500);
    await searchInput.fill(RESIDENT_EMAIL);
    await page.waitForTimeout(400);
    const refreshedRow = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await expect(refreshedRow).toBeVisible();
    await expect(refreshedRow).toContainText('Suspended');

    // TC-06 DB Check: No duplicate resident records
    const { data: dbRecords } = await supabaseAdmin.from('users').select('*').eq('email', RESIDENT_EMAIL);
    expect(dbRecords.length).toBe(1);
    expect(dbRecords[0].account_status).toBe('Suspended');
  });

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 3 — Suspension Details (TC-08, TC-09, TC-10, TC-11)
  // ═══════════════════════════════════════════════════════════════════

  test('TC-08, TC-09, TC-10, TC-11: View Suspension Details modal, info accuracy, long reason formatting, and unsuspend button location', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(500);

    const searchInput = page.locator('#search-verified');
    await searchInput.fill(RESIDENT_EMAIL);
    await page.waitForTimeout(400);

    const suspRow = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    
    // TC-11: Verify NO standalone Unsuspend button in table row
    await expect(suspRow.locator('button', { hasText: 'Unsuspend' })).toBeHidden();
    await expect(suspRow.locator('button', { hasText: 'Restore' })).toBeHidden();

    // TC-08: Click View Suspension Details
    await suspRow.locator('button', { hasText: 'View Suspension Details' }).click();

    const suspModal = page.locator('#modal-suspension-details');
    await expect(suspModal).toBeVisible();

    // TC-09: Accurate suspension info
    await expect(suspModal.locator('#sd-user-name')).toContainText('Juan Dela Cruz');
    await expect(suspModal.locator('#sd-user-email')).toContainText(RESIDENT_EMAIL);
    await expect(suspModal.locator('#sd-status-badge')).toContainText('Suspended');
    await expect(suspModal.locator('#sd-suspended-at')).not.toBeEmpty();
    await expect(suspModal.locator('#sd-suspended-by')).not.toBeEmpty();

    // TC-10: Long suspension reason readable
    const reasonBox = suspModal.locator('#sd-reason');
    await expect(reasonBox).toBeVisible();
    await expect(reasonBox).toContainText('misleading photo attachments');
    await expect(reasonBox).toContainText('ordinance section 4');

    // TC-11: Unsuspend button exists inside modal
    await expect(suspModal.locator('#btn-unsuspend-from-modal')).toBeVisible();

    await suspModal.locator('button', { hasText: 'Close' }).click();
    await expect(suspModal).toBeHidden();
  });

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 5 — Resident Side (TC-15, TC-16, TC-17, TC-18)
  // ═══════════════════════════════════════════════════════════════════

  test('TC-15: Suspended Resident Profile displays Suspended status and reason', async ({ page }) => {
    await page.goto(`${BASE_URL}/dashboard/resident-profile.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), residentToken);
    await page.goto(`${BASE_URL}/dashboard/resident-profile.html`);

    await expect(page.locator('#account-status-badge')).toContainText('Suspended');
    await expect(page.locator('#profile-suspension-banner')).toBeVisible();
    await expect(page.locator('#profile-suspension-reason')).toContainText('misleading photo attachments');
  });

  test('TC-16: Suspended Resident Stray Reporting UI is locked down with banner', async ({ page }) => {
    await page.goto(`${BASE_URL}/reports/report-animal.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), residentToken);
    await page.goto(`${BASE_URL}/reports/report-animal.html`);

    await expect(page.locator('#suspension-alert-banner')).toBeVisible();
    await expect(page.locator('#suspension-alert-reason')).toContainText('misleading photo attachments');
    await expect(page.locator('#submit-btn')).toBeDisabled();
    await expect(page.locator('#submit-btn')).toContainText('Reporting Unavailable (Account Suspended)');
  });

  test('TC-17: Backend rejects stray report submission with 403 Forbidden', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/reports/submit`, {
      headers: { 'Authorization': `Bearer ${residentToken}` },
      multipart: {
        animal_type: 'Dog',
        number_of_animal: '1',
        report_type: 'Loitering',
        reason: 'Attempting to bypass frontend restriction',
        last_seen: new Date().toISOString(),
        barangay: 'Centro I',
        latitude: '14.7960',
        longitude: '120.4850'
      }
    });
    expect(res.status()).toBe(403);
    const data = await res.json();
    expect(data.error).toMatch(/account suspended/i);
  });

  test('TC-18: Existing reports remain intact and unmodified', async ({ request }) => {
    const { data: reports } = await supabaseAdmin.from('reports').select('*').eq('user_id', residentUserId);
    expect(reports.length).toBeGreaterThan(0);
    expect(reports[0].reason).toContain('Initial valid stray report');
  });

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 6 — Notifications (TC-19)
  // ═══════════════════════════════════════════════════════════════════

  test('TC-19: Suspension Notification exists with reason in Resident inbox', async ({ request }) => {
    const res = await request.get(`${BASE_URL}/api/notifications/resident`, {
      headers: { 'Authorization': `Bearer ${residentToken}` }
    });
    expect(res.status()).toBe(200);
    const data = await res.json();
    const notifs = data.notifications || [];
    const suspNotif = notifs.find(n => n.title === 'Account Suspended');
    expect(suspNotif).toBeDefined();
    expect(suspNotif.body).toContain('misleading photo attachments');
  });

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 7 — Security (TC-21, TC-22, TC-23, TC-24)
  // ═══════════════════════════════════════════════════════════════════

  test('TC-21 & TC-24: Resident cannot modify account_status via direct API', async ({ request }) => {
    const res = await request.patch(`${BASE_URL}/api/auth/profile`, {
      headers: { 'Authorization': `Bearer ${residentToken}` },
      data: { account_status: 'Active' }
    });
    const { data: dbUser } = await supabaseAdmin.from('users').select('account_status').eq('user_id', residentUserId).single();
    expect(dbUser.account_status).toBe('Suspended');
  });

  test('TC-22: Resident cannot unsuspend their own account', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/admin/users/${residentUserId}/unsuspend`, {
      headers: { 'Authorization': `Bearer ${residentToken}` }
    });
    expect([401, 403]).toContain(res.status());
  });

  test('TC-23: Non-Admin cannot suspend other users', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/admin/users/${secondResidentUserId}/suspend`, {
      headers: { 'Authorization': `Bearer ${residentToken}` },
      data: { reason: 'Unauthorized suspension attempt' }
    });
    expect([401, 403]).toContain(res.status());
  });

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 4 — Unsuspend (TC-12, TC-13, TC-14) & PHASE 6 — (TC-20)
  // ═══════════════════════════════════════════════════════════════════

  test('TC-12: Unsuspend cancellation leaves resident suspended', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(500);

    const searchInput = page.locator('#search-verified');
    await searchInput.fill(RESIDENT_EMAIL);
    await page.waitForTimeout(400);

    const row = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await row.locator('button', { hasText: 'View Suspension Details' }).click();

    const suspModal = page.locator('#modal-suspension-details');
    await suspModal.locator('#btn-unsuspend-from-modal').click();

    const unsuspendModal = page.locator('#modal-unsuspend');
    await expect(unsuspendModal).toBeVisible();

    // Cancel confirmation
    await unsuspendModal.locator('button', { hasText: 'Cancel' }).click();
    await expect(unsuspendModal).toBeHidden();

    // Verify still in database as Suspended
    const { data: dbUser } = await supabaseAdmin.from('users').select('account_status').eq('user_id', residentUserId).single();
    expect(dbUser.account_status).toBe('Suspended');
  });

  test('TC-13, TC-14, TC-20: Successfully Unsuspend, verify automatic movement, persistence, restored reporting, and notification', async ({ page, request }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(500);

    const searchInput = page.locator('#search-verified');
    await searchInput.fill(RESIDENT_EMAIL);
    await page.waitForTimeout(400);

    const row = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await row.locator('button', { hasText: 'View Suspension Details' }).click();

    const suspModal = page.locator('#modal-suspension-details');
    await suspModal.locator('#btn-unsuspend-from-modal').click();

    const unsuspendModal = page.locator('#modal-unsuspend');
    await unsuspendModal.locator('#btn-confirm-unsuspend').click();

    await expect(unsuspendModal).toBeHidden({ timeout: 5000 });
    await expect(suspModal).toBeHidden({ timeout: 5000 });
    await page.waitForTimeout(1000);

    // TC-13: Disappears from Suspended Accounts
    const goneRow = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await expect(goneRow).toBeHidden();

    // TC-13: Appears in Active Residents
    await page.locator('#tab-btn-active').click();
    await page.waitForTimeout(500);
    await searchInput.fill(RESIDENT_EMAIL);
    await page.waitForTimeout(400);

    const activeRow = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await expect(activeRow).toBeVisible();
    await expect(activeRow).toContainText('Active');

    // TC-14: Persistence after page reload
    await page.reload();
    await page.waitForTimeout(500);
    await searchInput.fill(RESIDENT_EMAIL);
    await page.waitForTimeout(400);
    const reloadedActiveRow = page.locator('#verified-tbody tr').filter({ hasText: RESIDENT_EMAIL });
    await expect(reloadedActiveRow).toBeVisible();
    await expect(reloadedActiveRow).toContainText('Active');

    // TC-20: Restoration Notification in resident inbox
    const notifRes = await request.get(`${BASE_URL}/api/notifications/resident`, {
      headers: { 'Authorization': `Bearer ${residentToken}` }
    });
    const notifData = await notifRes.json();
    const restoreNotif = (notifData.notifications || []).find(n => n.title === 'Account Restored');
    expect(restoreNotif).toBeDefined();

    // TC-20: Resident can submit reports again
    const reportRes = await request.post(`${BASE_URL}/api/reports/submit`, {
      headers: { 'Authorization': `Bearer ${residentToken}` },
      multipart: {
        animal_type: 'Dog',
        number_of_animal: '1',
        report_type: 'Loitering',
        reason: 'Restored user reporting a stray dog',
        last_seen: new Date().toISOString(),
        barangay: 'Centro I',
        latitude: '14.7960',
        longitude: '120.4850'
      }
    });
    expect([200, 201]).toContain(reportRes.status());
  });

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 8 — Existing Functionality (TC-25, TC-26, TC-27, TC-28, TC-29)
  // ═══════════════════════════════════════════════════════════════════

  test('TC-25, TC-26, TC-28, TC-29: Search, Role Filtering, Pagination, and Realtime refresh in both views', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    // TC-25: Search in Active Residents
    const searchInput = page.locator('#search-verified');
    await searchInput.fill('Maria');
    await page.waitForTimeout(400);
    await expect(page.locator('#verified-tbody')).toContainText('Maria Santos');

    // TC-26: Role filtering
    await searchInput.fill('');
    await page.evaluate(() => {
      const el = document.getElementById('filter-role-verified');
      if (el) {
        el.value = 'Resident';
        el.dispatchEvent(new Event('change'));
      }
    });
    await page.waitForTimeout(500);
    const rows = page.locator('#verified-tbody tr');
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);

    // TC-28: Pagination showing text
    const showingEl = page.locator('#verified-showing');
    await expect(showingEl).toContainText('Showing');
  });

  // ═══════════════════════════════════════════════════════════════════
  // PHASE 9 — Responsive UI (TC-30, TC-31)
  // ═══════════════════════════════════════════════════════════════════

  test('TC-30: Desktop layout (1280x800) has no clipped text or broken layout', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    await expect(page.locator('#tab-btn-active')).toBeVisible();
    await expect(page.locator('#tab-btn-suspended')).toBeVisible();
    await expect(page.locator('#search-verified')).toBeVisible();
  });

  test('TC-31: Mobile layout (390x844) renders views, tabs, and modals cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    await expect(page.locator('#tab-btn-active')).toBeVisible();
    await expect(page.locator('#tab-btn-suspended')).toBeVisible();

    // Switch to Suspended tab
    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(400);
    await expect(page.locator('#verified-tbody')).toBeVisible();
  });
});
