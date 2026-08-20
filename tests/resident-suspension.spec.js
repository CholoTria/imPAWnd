const { test, expect } = require('@playwright/test');
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

const BASE_URL = 'http://localhost:3000';
const ADMIN_EMAIL = 'admin_suspension_test@example.com';
const RESIDENT_EMAIL = 'resident_suspension_test@example.com';
const TEST_PASSWORD = 'Password123!';

let adminUserId = null;
let residentUserId = null;
let adminToken = null;
let residentToken = null;

// Helper to setup test users
async function setupUsers() {
  // Cleanup prior users if any
  const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
  for (const email of [ADMIN_EMAIL, RESIDENT_EMAIL]) {
    const existing = listData?.users?.find(u => u.email === email);
    if (existing) {
      await supabaseAdmin.from('notifications').delete().eq('sent_by', existing.id);
      await supabaseAdmin.from('notification_recipients').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('verifications').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('reports').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('users').delete().eq('user_id', existing.id);
      await supabaseAdmin.auth.admin.deleteUser(existing.id);
    }
  }

  // 1. Create Admin
  const { data: adminAuth, error: adminErr } = await supabaseAdmin.auth.admin.createUser({
    email: ADMIN_EMAIL,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  if (adminErr) throw adminErr;
  adminUserId = adminAuth.user.id;

  await supabaseAdmin.from('users').insert({
    user_id: adminUserId,
    email: ADMIN_EMAIL,
    given_name: 'Admin',
    last_name: 'User',
    role: 'Admin',
    barangay: 'Centro I',
    email_verified: true,
    id_verified: true,
    account_status: 'Active'
  });

  // 2. Create Resident
  const { data: residentAuth, error: resErr } = await supabaseAdmin.auth.admin.createUser({
    email: RESIDENT_EMAIL,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  if (resErr) throw resErr;
  residentUserId = residentAuth.user.id;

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
}

async function cleanupUsers() {
  const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
  for (const email of [ADMIN_EMAIL, RESIDENT_EMAIL]) {
    const existing = listData?.users?.find(u => u.email === email);
    if (existing) {
      await supabaseAdmin.from('notification_recipients').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('notifications').delete().eq('sent_by', existing.id);
      await supabaseAdmin.from('reports').delete().eq('user_id', existing.id);
      await supabaseAdmin.from('users').delete().eq('user_id', existing.id);
      await supabaseAdmin.auth.admin.deleteUser(existing.id);
    }
  }
}

test.describe('Resident Suspension System — Comprehensive Test Suite', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ request }) => {
    await setupUsers();

    // Login Admin to get token
    const adminLoginRes = await request.post(`${BASE_URL}/api/auth/login`, {
      data: { email: ADMIN_EMAIL, password: TEST_PASSWORD }
    });
    const adminLoginData = await adminLoginRes.json();
    adminToken = adminLoginData.access_token;

    // Login Resident to get token
    const residentLoginRes = await request.post(`${BASE_URL}/api/auth/login`, {
      data: { email: RESIDENT_EMAIL, password: TEST_PASSWORD }
    });
    const residentLoginData = await residentLoginRes.json();
    residentToken = residentLoginData.access_token;
  });

  test.afterAll(async () => {
    await cleanupUsers();
  });

  // ── Scenario 1: Suspend endpoint requires valid reason ──
  test('Scenario 1: Suspend endpoint rejects empty or whitespace reason with 400', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/admin/users/${residentUserId}/suspend`, {
      headers: { 'Authorization': `Bearer ${adminToken}` },
      data: { reason: '   ' }
    });
    expect(res.status()).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/reason is required/i);
  });

  // ── Scenario 2: Admin accounts cannot be suspended ──
  test('Scenario 2: Suspend endpoint rejects suspending an Admin account', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/admin/users/${adminUserId}/suspend`, {
      headers: { 'Authorization': `Bearer ${adminToken}` },
      data: { reason: 'Test reason' }
    });
    expect(res.status()).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/admin accounts cannot be suspended/i);
  });

  // ── Scenario 3: Non-admins cannot call suspend/unsuspend endpoints ──
  test('Scenario 3: Non-admin resident cannot suspend other users (403/401)', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/admin/users/${residentUserId}/suspend`, {
      headers: { 'Authorization': `Bearer ${residentToken}` },
      data: { reason: 'Unauthorized attempt' }
    });
    expect([401, 403]).toContain(res.status());
  });

  // ── Scenario 4: Admin successfully suspends a resident ──
  test('Scenario 4: Admin successfully suspends resident and creates automated notification', async ({ request }) => {
    const suspensionReason = 'Submitting false stray animal reports repeatedly';

    const res = await request.post(`${BASE_URL}/api/admin/users/${residentUserId}/suspend`, {
      headers: { 'Authorization': `Bearer ${adminToken}` },
      data: { reason: suspensionReason }
    });
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.account_status).toBe('Suspended');

    // Verify database status
    const { data: dbUser } = await supabaseAdmin
      .from('users')
      .select('account_status')
      .eq('user_id', residentUserId)
      .single();
    expect(dbUser.account_status).toBe('Suspended');

    // Verify automated notification in DB
    const { data: notifs } = await supabaseAdmin
      .from('notifications')
      .select('*, notification_recipients!inner(*)')
      .eq('notification_recipients.user_id', residentUserId)
      .order('sent_at', { ascending: false });

    const suspendNotif = notifs?.find(n => n.title === 'Account Suspended');
    expect(suspendNotif).toBeDefined();
    expect(suspendNotif.body).toContain(suspensionReason);
    expect(suspendNotif.type).toBe('Accounts');
  });

  // ── Scenario 5: Cannot re-suspend an already suspended resident ──
  test('Scenario 5: Suspend endpoint rejects suspending an already suspended resident', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/admin/users/${residentUserId}/suspend`, {
      headers: { 'Authorization': `Bearer ${adminToken}` },
      data: { reason: 'Another reason' }
    });
    expect(res.status()).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/already suspended/i);
  });

  // ── Scenario 6: Profile & Status APIs return suspension metadata ──
  test('Scenario 6: GET /api/auth/me and GET /api/auth/status return account_status and suspension details', async ({ request }) => {
    const resMe = await request.get(`${BASE_URL}/api/auth/me`, {
      headers: { 'Authorization': `Bearer ${residentToken}` }
    });
    expect(resMe.status()).toBe(200);
    const dataMe = await resMe.json();
    expect(dataMe.user.account_status).toBe('Suspended');
    expect(dataMe.user.suspension_reason).toContain('Submitting false stray animal reports');
    expect(dataMe.user.suspended_at).toBeTruthy();

    const resStatus = await request.get(`${BASE_URL}/api/auth/status`, {
      headers: { 'Authorization': `Bearer ${residentToken}` }
    });
    expect(resStatus.status()).toBe(200);
    const dataStatus = await resStatus.json();
    expect(dataStatus.account_status).toBe('Suspended');
    expect(dataStatus.suspension_reason).toContain('Submitting false stray animal reports');
  });

  // ── Scenario 7: Suspended resident is blocked from submitting stray animal reports (Backend API) ──
  test('Scenario 7: POST /api/reports/submit rejects submissions from suspended residents with 403 Forbidden', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/reports/submit`, {
      headers: { 'Authorization': `Bearer ${residentToken}` },
      data: {
        animal_type: 'Dog',
        number_of_animal: '1',
        report_type: 'Stray Dog Sighting',
        reason: 'Aggressive dog chasing people',
        last_seen: new Date().toISOString(),
        barangay: 'Centro I',
        latitude: '14.7960',
        longitude: '120.4850'
      }
    });
    expect(res.status()).toBe(403);
    const data = await res.json();
    expect(data.error).toMatch(/account suspended/i);
    expect(data.isSuspended).toBe(true);
  });

  // ── Scenario 8: Admin User Management UI displays Suspended Accounts Tab & View Suspension Details ──
  test('Scenario 8: Admin Manage Users UI separates Suspended accounts into dedicated tab with View Suspension Details modal', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    // 1. By default, Active Residents tab is selected: suspended resident should NOT be present
    const searchInput = page.locator('#search-verified');
    await searchInput.fill('resident_suspension_test@example.com');
    await page.waitForTimeout(500);

    const activeRow = page.locator('#verified-tbody tr').filter({ hasText: 'resident_suspension_test@example.com' });
    await expect(activeRow).toBeHidden();

    // 2. Switch to Suspended Accounts tab
    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(500);

    // Search in Suspended Accounts tab
    await searchInput.fill('resident_suspension_test@example.com');
    await page.waitForTimeout(500);

    // Verify row shows in Suspended Accounts table with Suspended badge and both action buttons
    const tableRow = page.locator('#verified-tbody tr').filter({ hasText: 'resident_suspension_test@example.com' });
    await expect(tableRow).toBeVisible();
    await expect(tableRow).toContainText('Suspended');
    await expect(tableRow.locator('button', { hasText: 'View Details' })).toBeVisible();
    await expect(tableRow.locator('button', { hasText: 'View Suspension Details' })).toBeVisible();

    // 3. Click "View Details" (Resident basic details)
    await tableRow.locator('button', { hasText: 'View Details' }).click();
    const detailsModal = page.locator('#modal-details');
    await expect(detailsModal).toBeVisible();
    await expect(detailsModal.locator('#d-account-status')).toContainText('Suspended');
    await expect(detailsModal.locator('#d-btn-suspend')).toBeHidden();
    await detailsModal.locator('button', { hasText: 'Close' }).click();
    await expect(detailsModal).toBeHidden();

    // 4. Click "View Suspension Details" from table row
    await tableRow.locator('button', { hasText: 'View Suspension Details' }).click();
    const suspDetailsModal = page.locator('#modal-suspension-details');
    await expect(suspDetailsModal).toBeVisible();
    await expect(suspDetailsModal.locator('#sd-status-badge')).toContainText('Suspended');
    await expect(suspDetailsModal.locator('#sd-reason')).toContainText('Submitting false stray animal reports');
    await expect(suspDetailsModal.locator('#sd-suspended-at')).toBeVisible();
    await expect(suspDetailsModal.locator('#sd-suspended-by')).toBeVisible();
    await expect(suspDetailsModal.locator('#btn-unsuspend-from-modal')).toBeVisible();

    // Close modal
    await suspDetailsModal.locator('button', { hasText: 'Close' }).click();
    await expect(suspDetailsModal).toBeHidden();
  });

  // ── Scenario 9: Resident Stray Reporting UI displays Suspension Alert Banner and disables inputs ──
  test('Scenario 9: Resident Stray Reporting UI shows Suspension Warning Banner and disables form when suspended', async ({ page }) => {
    await page.goto(`${BASE_URL}/reports/report-animal.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), residentToken);
    await page.goto(`${BASE_URL}/reports/report-animal.html`);

    // Banner should be visible with reason
    const suspBanner = page.locator('#suspension-alert-banner');
    await expect(suspBanner).toBeVisible({ timeout: 5000 });
    await expect(page.locator('#suspension-alert-reason')).toContainText('Submitting false stray animal reports');

    // Submit button should be disabled with explanation
    const submitBtn = page.locator('#submit-btn');
    await expect(submitBtn).toBeDisabled();
    await expect(submitBtn).toContainText('Reporting Unavailable (Account Suspended)');
  });

  // ── Scenario 10: Resident Profile UI shows Suspended status, banner, and modal info ──
  test('Scenario 10: Resident Profile UI displays Account Status: Suspended and suspension banner', async ({ page }) => {
    await page.goto(`${BASE_URL}/dashboard/resident-profile.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), residentToken);
    await page.goto(`${BASE_URL}/dashboard/resident-profile.html`);

    // Verify Account Status badge in profile card
    const accBadge = page.locator('#account-status-badge');
    await expect(accBadge).toBeVisible();
    await expect(accBadge).toContainText('Suspended');

    // Verify suspension banner
    const banner = page.locator('#profile-suspension-banner');
    await expect(banner).toBeVisible();
    await expect(page.locator('#profile-suspension-reason')).toContainText('Submitting false stray animal reports');

    // Open View Details Modal
    await page.locator('#btn-view-details').click();
    const detailsModal = page.locator('#details-modal');
    await expect(detailsModal).toBeVisible();
    await expect(detailsModal.locator('#modal-account-status-badge')).toContainText('Suspended');
    await expect(detailsModal.locator('#modal-suspension-info')).toBeVisible();
    await expect(detailsModal.locator('#modal-suspension-reason')).toContainText('Submitting false stray animal reports');
  });

  // ── Scenario 11: Admin unsuspends / restores the resident account ──
  test('Scenario 11: Admin restores resident account back to Active and creates restoration notification', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/admin/users/${residentUserId}/unsuspend`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.account_status).toBe('Active');

    // Verify database status
    const { data: dbUser } = await supabaseAdmin
      .from('users')
      .select('account_status')
      .eq('user_id', residentUserId)
      .single();
    expect(dbUser.account_status).toBe('Active');

    // Verify restoration notification
    const { data: notifs } = await supabaseAdmin
      .from('notifications')
      .select('*, notification_recipients!inner(*)')
      .eq('notification_recipients.user_id', residentUserId)
      .order('sent_at', { ascending: false });

    const restoreNotif = notifs?.find(n => n.title === 'Account Restored');
    expect(restoreNotif).toBeDefined();
    expect(restoreNotif.body).toMatch(/account has been restored/i);
  });

  // ── Scenario 12: Cannot unsuspend an already Active resident ──
  test('Scenario 12: Unsuspend endpoint rejects restoring an already Active resident', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/admin/users/${residentUserId}/unsuspend`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    expect(res.status()).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/not currently suspended/i);
  });

  // ── Scenario 13: Restored resident can now submit stray animal reports ──
  test('Scenario 13: Restored resident can submit stray animal reports successfully', async ({ request }) => {
    const res = await request.post(`${BASE_URL}/api/reports/submit`, {
      headers: { 'Authorization': `Bearer ${residentToken}` },
      multipart: {
        animal_type: 'Dog',
        number_of_animal: '1',
        report_type: 'Loitering',
        reason: 'Restored user reporting stray animal in Orani',
        last_seen: new Date().toISOString(),
        barangay: 'Centro I',
        latitude: '14.7960',
        longitude: '120.4850'
      }
    });
    expect([200, 201]).toContain(res.status());
    const data = await res.json();
    expect(data.message).toMatch(/report submitted successfully/i);
  });

  // ── Scenario 14: Restored Resident UI reflects Active status across all pages ──
  test('Scenario 14: Resident UI reflects Account Status: Active on Profile, Dashboard, and Report pages', async ({ page }) => {
    // 1. Check Profile
    await page.goto(`${BASE_URL}/dashboard/resident-profile.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), residentToken);
    await page.goto(`${BASE_URL}/dashboard/resident-profile.html`);

    await expect(page.locator('#account-status-badge')).toContainText('Active');
    await expect(page.locator('#profile-suspension-banner')).toBeHidden();

    // 2. Check Report Animal
    await page.goto(`${BASE_URL}/reports/report-animal.html`);
    await expect(page.locator('#suspension-alert-banner')).toBeHidden();
    await expect(page.locator('#submit-btn')).toContainText('Submit Stray Animal Report');
  });

  // ── Scenario 15: Admin UI interactive suspension flow & automatic view movement ──
  test('Scenario 15: Admin UI full interactive suspend modal workflow and automatic view movement', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    // Search for test resident in Active Residents tab
    const searchInput = page.locator('#search-verified');
    await searchInput.fill('resident_suspension_test@example.com');
    await page.waitForTimeout(500);

    const tableRow = page.locator('#verified-tbody tr').filter({ hasText: 'resident_suspension_test@example.com' });
    await tableRow.locator('button', { hasText: 'View Details' }).click();

    // Click "Suspend Resident" button in details modal
    const detailsModal = page.locator('#modal-details');
    await expect(detailsModal.locator('#d-btn-suspend')).toBeVisible();
    await detailsModal.locator('#d-btn-suspend').click();

    // Verify Suspend Modal is opened
    const suspModal = page.locator('#modal-suspend');
    await expect(suspModal).toBeVisible();

    // Try submitting without reason (should validate)
    await suspModal.locator('#btn-confirm-suspend').click();
    await expect(suspModal.locator('#suspend-error-msg')).toBeVisible();

    // Fill valid reason and submit
    await suspModal.locator('#suspend-reason').fill('Spamming irrelevant stray reports');
    await suspModal.locator('#btn-confirm-suspend').click();

    // Wait for modal to close and table to refresh
    await expect(suspModal).toBeHidden({ timeout: 5000 });
    await page.waitForTimeout(1000);

    // Resident must NO LONGER appear in Active Residents view
    const activeRow = page.locator('#verified-tbody tr').filter({ hasText: 'resident_suspension_test@example.com' });
    await expect(activeRow).toBeHidden();

    // Switch to Suspended Accounts tab -> Resident MUST appear here
    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(1000);
    await searchInput.fill('resident_suspension_test@example.com');
    await searchInput.dispatchEvent('input');
    await page.waitForTimeout(1000);

    const suspendedRow = page.locator('#verified-tbody tr').filter({ hasText: 'resident_suspension_test@example.com' });
    await expect(suspendedRow).toBeVisible();
    await expect(suspendedRow).toContainText('Suspended');
  });

  // ── Scenario 16: Admin UI full interactive restore modal workflow via Suspension Details modal ──
  test('Scenario 16: Admin UI full interactive restore modal workflow via Suspension Details modal and view movement', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/manage-users.html`);
    await page.evaluate((token) => localStorage.setItem('access_token', token), adminToken);
    await page.goto(`${BASE_URL}/admin/manage-users.html`);

    // Switch to Suspended Accounts tab
    await page.locator('#tab-btn-suspended').click();
    await page.waitForTimeout(500);

    const searchInput = page.locator('#search-verified');
    await searchInput.fill('resident_suspension_test@example.com');
    await page.waitForTimeout(500);

    const tableRow = page.locator('#verified-tbody tr').filter({ hasText: 'resident_suspension_test@example.com' });
    
    // Flow: Click "View Suspension Details" button in table row
    await tableRow.locator('button', { hasText: 'View Suspension Details' }).click();

    // Verify Suspension Details modal is opened
    const suspModal = page.locator('#modal-suspension-details');
    await expect(suspModal).toBeVisible();
    await expect(suspModal.locator('#sd-status-badge')).toContainText('Suspended');

    // Click "Unsuspend Resident" inside the modal
    await suspModal.locator('#btn-unsuspend-from-modal').click();

    // Verify Restore confirmation modal is opened
    const unsuspendModal = page.locator('#modal-unsuspend');
    await expect(unsuspendModal).toBeVisible();

    // Click confirm restore
    await unsuspendModal.locator('#btn-confirm-unsuspend').click();
    await expect(unsuspendModal).toBeHidden({ timeout: 5000 });
    await expect(suspModal).toBeHidden({ timeout: 5000 });
    await page.waitForTimeout(1000);

    // In Suspended Accounts tab, the user should be gone (or empty state if none left)
    const goneSuspendedRow = page.locator('#verified-tbody tr').filter({ hasText: 'resident_suspension_test@example.com' });
    await expect(goneSuspendedRow).toBeHidden();

    // Switch to Active Residents tab -> Resident should be present with Active badge
    await page.locator('#tab-btn-active').click();
    await page.waitForTimeout(1000);
    await searchInput.fill('resident_suspension_test@example.com');
    await searchInput.dispatchEvent('input');
    await page.waitForTimeout(1000);

    const activeRow = page.locator('#verified-tbody tr').filter({ hasText: 'resident_suspension_test@example.com' });
    await expect(activeRow).toBeVisible();
    await expect(activeRow).toContainText('Online');
    await expect(activeRow.locator('button', { hasText: 'View Suspension Details' })).toBeHidden();
  });

  // ── Scenario 17: Resident notifications inbox contains Account notifications ──
  test('Scenario 17: Resident receives Account Suspended and Account Restored notifications in inbox', async ({ request }) => {
    const res = await request.get(`${BASE_URL}/api/notifications/resident`, {
      headers: { 'Authorization': `Bearer ${residentToken}` }
    });
    expect(res.status()).toBe(200);
    const data = await res.json();
    const notifs = data.notifications || [];

    const suspendedNotif = notifs.find(n => n.title === 'Account Suspended');
    const restoredNotif = notifs.find(n => n.title === 'Account Restored');

    expect(suspendedNotif).toBeDefined();
    expect(suspendedNotif.type).toBe('Accounts');
    expect(restoredNotif).toBeDefined();
    expect(restoredNotif.type).toBe('Accounts');
  });
});
