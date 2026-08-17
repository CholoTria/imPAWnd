const { test, expect } = require('@playwright/test');
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

const BASE_URL = 'http://localhost:3000';
const TEST_EMAIL = 'test_pw_change_user@example.com';
const INITIAL_PASSWORD = 'Password123!';
const NEW_PASSWORD = 'NewPassword456!';

// Helper to ensure test user exists in auth and public.users
async function setupTestUser(password = INITIAL_PASSWORD) {
  // Check if exists and remove to start fresh
  const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
  const existingUser = listData?.users?.find(u => u.email === TEST_EMAIL);
  if (existingUser) {
    await supabaseAdmin.auth.admin.deleteUser(existingUser.id);
    await supabaseAdmin.from('users').delete().eq('user_id', existingUser.id);
  }

  // Create user in Supabase auth
  const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: TEST_EMAIL,
    password: password,
    email_confirm: true,
  });
  if (authError) throw authError;

  // Insert profile in public.users
  const { error: dbError } = await supabaseAdmin.from('users').insert({
    user_id: authUser.user.id,
    email: TEST_EMAIL,
    given_name: 'Resident',
    last_name: 'Tester',
    role: 'Resident',
    barangay: 'Centro I',
    email_verified: true,
    id_verified: true
  });
  if (dbError) throw dbError;

  return authUser.user.id;
}

async function cleanupTestUser() {
  const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
  const existingUser = listData?.users?.find(u => u.email === TEST_EMAIL);
  if (existingUser) {
    await supabaseAdmin.auth.admin.deleteUser(existingUser.id);
    await supabaseAdmin.from('users').delete().eq('user_id', existingUser.id);
  }
}

test.describe('Resident Profile — Change Password End-to-End Suite', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    await setupTestUser(INITIAL_PASSWORD);
  });

  test.afterAll(async () => {
    await cleanupTestUser();
  });

  test('1. Desktop Flow — Full Validation, Incorrect Password, Successful Change, and Login Verification', async ({ page }) => {
    test.setTimeout(60000);
    const consoleErrors = [];
    const failedRequests = [];

    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    page.on('requestfailed', req => {
      failedRequests.push(`${req.method()} ${req.url()} - ${req.failure()?.errorText}`);
    });

    await page.setViewportSize({ width: 1280, height: 800 });

    // Step A: Login with initial password
    await page.goto(`${BASE_URL}/login.html`);
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', INITIAL_PASSWORD);
    await page.click('button[type="submit"]');

    // Wait for redirect to user dashboard
    await page.waitForURL('**/dashboard/user-dashboard.html', { timeout: 10000 });
    await expect(page.locator('#profile-full-name')).toBeVisible();

    // Step B: Open Account Details modal & Change Password modal
    await page.click('#btn-view-details');
    const detailsModal = page.locator('#details-modal');
    await expect(detailsModal).toBeVisible();

    await page.click('#btn-change-password-modal');
    const cpModal = page.locator('#change-password-modal');
    await expect(cpModal).toBeVisible();

    // Step C: Verify Show/Hide password toggle buttons
    const currentPwInput = page.locator('#current-password');
    const newPwInput = page.locator('#new-password');
    const confirmPwInput = page.locator('#confirm-password');

    await expect(currentPwInput).toHaveAttribute('type', 'password');
    await expect(newPwInput).toHaveAttribute('type', 'password');
    await expect(confirmPwInput).toHaveAttribute('type', 'password');

    // Test toggle on current password
    const toggleCurrentBtn = page.locator('button[aria-label="Toggle current password visibility"]');
    await toggleCurrentBtn.click();
    await expect(currentPwInput).toHaveAttribute('type', 'text');
    await toggleCurrentBtn.click();
    await expect(currentPwInput).toHaveAttribute('type', 'password');

    // Step D: Test Empty Current Password
    await currentPwInput.fill('');
    await newPwInput.fill(NEW_PASSWORD);
    await confirmPwInput.fill(NEW_PASSWORD);
    await page.click('#save-change-password-btn');
    await expect(page.locator('#toast-container')).toContainText(/Please enter your current password/i);

    // Step E: Test Empty New Password
    await currentPwInput.fill(INITIAL_PASSWORD);
    await newPwInput.fill('');
    await confirmPwInput.fill(NEW_PASSWORD);
    await page.click('#save-change-password-btn');
    await expect(page.locator('#toast-container')).toContainText(/Please enter your new password/i);

    // Step F: Test Password Mismatch
    await currentPwInput.fill(INITIAL_PASSWORD);
    await newPwInput.fill(NEW_PASSWORD);
    await confirmPwInput.fill('DifferentPassword789!');
    await page.click('#save-change-password-btn');
    await expect(page.locator('#toast-container')).toContainText(/New passwords do not match/i);

    // Step G: Test Short Password (< 8 characters)
    await currentPwInput.fill(INITIAL_PASSWORD);
    await newPwInput.fill('short');
    await confirmPwInput.fill('short');
    await page.click('#save-change-password-btn');
    await expect(page.locator('#toast-container')).toContainText(/at least 8 characters/i);

    // Step H: Test Same Password (New == Current)
    await currentPwInput.fill(INITIAL_PASSWORD);
    await newPwInput.fill(INITIAL_PASSWORD);
    await confirmPwInput.fill(INITIAL_PASSWORD);
    await page.click('#save-change-password-btn');
    await expect(page.locator('#toast-container')).toContainText(/different from current password/i);

    // Step I: Test Incorrect Current Password
    await currentPwInput.fill('WrongPassword999!');
    await newPwInput.fill(NEW_PASSWORD);
    await confirmPwInput.fill(NEW_PASSWORD);
    await page.click('#save-change-password-btn');
    await expect(page.locator('#toast-container')).toContainText(/Current password is incorrect/i);
    await expect(cpModal).toBeVisible();

    // Step J: Test Successful Password Change
    await currentPwInput.fill(INITIAL_PASSWORD);
    await newPwInput.fill(NEW_PASSWORD);
    await confirmPwInput.fill(NEW_PASSWORD);
    await page.click('#save-change-password-btn');

    // Wait for success toast & modal close
    await expect(page.locator('#toast-container')).toContainText(/Password changed successfully/i);
    await expect(cpModal).toBeHidden({ timeout: 5000 });

    // Close Details Modal before logging out
    await page.click('#close-details-modal');
    await expect(detailsModal).toBeHidden({ timeout: 5000 });

    // Step K: Log out
    await page.click('#btn-signout');
    await page.waitForURL('**/login.html', { timeout: 10000 });

    // Step L: Verify old password no longer works
    let dialogMessage = '';
    const dialogHandler = async dialog => {
      dialogMessage = dialog.message();
      await dialog.accept();
    };
    page.on('dialog', dialogHandler);

    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', INITIAL_PASSWORD);
    await page.click('button[type="submit"]');

    // Wait a brief moment for alert or toast
    await page.waitForTimeout(1000);
    page.off('dialog', dialogHandler);

    expect(dialogMessage || (await page.locator('#toast-container')?.textContent().catch(() => ''))).toMatch(/Invalid email or password|Login failed/i);
    expect(page.url()).toContain('/login.html');

    // Step M: Verify new password successfully logs in
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', NEW_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard/user-dashboard.html', { timeout: 10000 });
    await expect(page.locator('#profile-full-name')).toBeVisible();

    // Ensure no unexpected fatal console errors occurred
    const fatalErrors = consoleErrors.filter(e => 
      !e.includes('favicon') && 
      !e.includes('401') && 
      !e.includes('400') && 
      !e.includes('Current password is incorrect') && 
      !e.includes('Change password error')
    );
    expect(fatalErrors.length).toBe(0);
  });

  test('2. Mobile Flow — Responsive Viewport, Modals, Touch Toggles, and Password Change', async ({ page }) => {
    test.setTimeout(60000);
    // Set Mobile Viewport (iPhone / Android standard)
    await page.setViewportSize({ width: 390, height: 844 });

    // Step A: Login on mobile
    await page.goto(`${BASE_URL}/login.html`);
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', NEW_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard/user-dashboard.html', { timeout: 10000 });

    // Verify mobile header and user card
    await expect(page.locator('#profile-full-name')).toBeVisible();

    // Step B: Open Account Details on mobile
    const viewDetailsBtn = page.locator('#btn-view-details');
    await expect(viewDetailsBtn).toBeVisible();
    await viewDetailsBtn.click();

    const detailsModal = page.locator('#details-modal');
    await expect(detailsModal).toBeVisible();

    // Step C: Open Change Password on mobile
    const changePwBtn = page.locator('#btn-change-password-modal');
    await expect(changePwBtn).toBeVisible();
    await changePwBtn.click();

    const cpModal = page.locator('#change-password-modal');
    await expect(cpModal).toBeVisible();

    // Step D: Verify responsive layout (no horizontal scrollbar / overflow)
    const modalBox = page.locator('#change-password-modal .modal-box').first();
    await expect(modalBox).toBeVisible();
    const box = await modalBox.boundingBox();
    expect(box.width).toBeLessThanOrEqual(390);

    // Step E: Change password back to INITIAL_PASSWORD on mobile
    await page.fill('#current-password', NEW_PASSWORD);
    await page.fill('#new-password', INITIAL_PASSWORD);
    await page.fill('#confirm-password', INITIAL_PASSWORD);

    // Test eye toggles on mobile
    const toggleNewBtn = page.locator('button[aria-label="Toggle new password visibility"]');
    await toggleNewBtn.click();
    await expect(page.locator('#new-password')).toHaveAttribute('type', 'text');
    await toggleNewBtn.click();
    await expect(page.locator('#new-password')).toHaveAttribute('type', 'password');

    // Save changes
    await page.click('#save-change-password-btn');
    await expect(page.locator('#toast-container')).toContainText(/Password changed successfully/i);
    await expect(cpModal).toBeHidden({ timeout: 5000 });

    // Step F: Verify login with INITIAL_PASSWORD works again
    await page.goto(`${BASE_URL}/login.html`);
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', INITIAL_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard/user-dashboard.html', { timeout: 10000 });
    await expect(page.locator('#profile-full-name')).toBeVisible();
  });
});
