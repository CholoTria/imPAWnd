const { test, expect } = require('@playwright/test');
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

const BASE_URL = 'http://localhost:3000';
const TEST_EMAIL = 'test_forgot_password_user@example.com';
const INITIAL_PASSWORD = 'Password123!';
const NEW_PASSWORD = 'NewPassword456!';

// Helper to ensure test user exists in auth and public.users
async function setupTestUser(password = INITIAL_PASSWORD) {
  const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
  const existingUser = listData?.users?.find(u => u.email === TEST_EMAIL);
  if (existingUser) {
    await supabaseAdmin.auth.admin.deleteUser(existingUser.id);
    await supabaseAdmin.from('users').delete().eq('user_id', existingUser.id);
  }

  const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: TEST_EMAIL,
    password: password,
    email_confirm: true,
  });
  if (authError) throw authError;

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

test.describe('Resident Authentication — Forgot Password & Reset Password End-to-End Suite', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    await setupTestUser(INITIAL_PASSWORD);
  });

  test.afterAll(async () => {
    await cleanupTestUser();
  });

  test('1. Desktop Flow — Forgot Password Navigation, Input Validation, Nonexistent & Registered Emails', async ({ page }) => {
    // 1. Open login page
    await page.goto(`${BASE_URL}/login.html`);
    await page.waitForLoadState('networkidle');

    // ── Test Case 1: Open Forgot Password Modal ──
    const forgotLink = page.locator('#forgot-password-link');
    await expect(forgotLink).toBeVisible();
    await forgotLink.click();

    const forgotModal = page.locator('#forgot-password-modal');
    await expect(forgotModal).toBeVisible();
    await expect(page.locator('#reset-email')).toBeVisible();
    const sendResetBtn = page.locator('#send-reset-btn');
    await expect(sendResetBtn).toBeVisible();

    // Verify closing via Back to Login
    const backToLoginBtn = page.locator('#back-to-login');
    await backToLoginBtn.click();
    await expect(forgotModal).toBeHidden();

    // Reopen and test close button
    await forgotLink.click();
    await expect(forgotModal).toBeVisible();
    await page.locator('#close-forgot-modal').click();
    await expect(forgotModal).toBeHidden();

    // Reopen and test Escape key
    await forgotLink.click();
    await expect(forgotModal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(forgotModal).toBeHidden();

    // ── Test Case 2: Empty Email Submission ──
    await forgotLink.click();
    await expect(forgotModal).toBeVisible();
    const resetEmailInput = page.locator('#reset-email');
    await resetEmailInput.fill('');
    // Remove required attribute for testing JS validation fallback
    await page.evaluate(() => document.getElementById('reset-email')?.removeAttribute('required'));
    await sendResetBtn.click();

    const forgotError = page.locator('#forgot-error');
    await expect(forgotError).toBeVisible();
    await expect(forgotError).toContainText(/Please enter your email/i);

    // ── Test Case 3: Invalid Email Formats ──
    const invalidEmails = ['test', 'test@', '@example.com', 'test@example'];
    for (const badEmail of invalidEmails) {
      await resetEmailInput.fill(badEmail);
      await sendResetBtn.click();
      await expect(forgotError).toBeVisible();
      await expect(forgotError).toContainText(/valid email/i);
    }

    // ── Test Case 4: Nonexistent Email (Generic response to avoid enumeration) ──
    await resetEmailInput.fill('nonexistent_resident_user_9999@example.com');
    await sendResetBtn.click();

    const forgotMessage = page.locator('#forgot-message');
    await expect(forgotMessage).toBeVisible();
    await expect(forgotMessage).toContainText(/If an account exists/i);

    // ── Test Case 5 & 17: Valid Registered Email & Multiple Requests ──
    await resetEmailInput.fill(TEST_EMAIL);
    await sendResetBtn.click();
    await expect(forgotMessage).toBeVisible();
    await expect(forgotMessage).toContainText(/If an account exists/i);

    // Request second time (verify multiple requests handled without breaking state)
    await resetEmailInput.fill(TEST_EMAIL);
    await sendResetBtn.click();
    await expect(forgotMessage).toBeVisible();
    await expect(forgotMessage).toContainText(/If an account exists/i);

    await backToLoginBtn.click();
    await expect(forgotModal).toBeHidden();
  });

  test('2. Desktop Flow — Recovery Link, Form Validations, Password Reset, and Login Verification', async ({ page }) => {
    // ── Generate Recovery Link from Supabase ──
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: TEST_EMAIL,
      options: {
        redirectTo: `${BASE_URL}/login.html`
      }
    });
    expect(linkError).toBeNull();
    const actionLink = linkData.properties.action_link;
    expect(actionLink).toBeTruthy();

    // ── Test Case 6: Open recovery action link ──
    // Navigating to the Supabase verify action link redirects to /login.html#access_token=...&type=recovery
    await page.goto(actionLink);
    await page.waitForLoadState('networkidle');

    const resetModal = page.locator('#reset-password-modal');
    await expect(resetModal).toBeVisible();

    const resetTokenInput = page.locator('#reset-token');
    const tokenVal = await resetTokenInput.inputValue();
    expect(tokenVal.length).toBeGreaterThan(10);

    const newPasswordInput = page.locator('#new-password');
    const confirmPasswordInput = page.locator('#confirm-password');
    const resetSubmitBtn = page.locator('#reset-submit-btn');
    const resetError = page.locator('#reset-error');
    const resetSuccess = page.locator('#reset-success');

    // ── Show/Hide Password Eye Toggles in Reset Modal ──
    const toggleNewBtn = page.locator('#toggle-reset-new-password');
    const toggleConfBtn = page.locator('#toggle-reset-confirm-password');
    await newPasswordInput.fill('TestSecret123');
    await confirmPasswordInput.fill('TestSecret123');

    await expect(newPasswordInput).toHaveAttribute('type', 'password');
    await toggleNewBtn.click();
    await expect(newPasswordInput).toHaveAttribute('type', 'text');
    await toggleNewBtn.click();
    await expect(newPasswordInput).toHaveAttribute('type', 'password');

    await expect(confirmPasswordInput).toHaveAttribute('type', 'password');
    await toggleConfBtn.click();
    await expect(confirmPasswordInput).toHaveAttribute('type', 'text');
    await toggleConfBtn.click();
    await expect(confirmPasswordInput).toHaveAttribute('type', 'password');

    // ── Test Case 7: Weak Password (< 8 chars) ──
    await newPasswordInput.fill('short');
    await confirmPasswordInput.fill('short');
    // Remove minlength for testing JS validation
    await page.evaluate(() => {
      document.getElementById('new-password')?.removeAttribute('minlength');
      document.getElementById('confirm-password')?.removeAttribute('minlength');
    });
    await resetSubmitBtn.click();
    await expect(resetError).toBeVisible();
    await expect(resetError).toContainText(/at least 8 characters/i);

    // ── Test Case 8: Password Mismatch ──
    await newPasswordInput.fill(NEW_PASSWORD);
    await confirmPasswordInput.fill('DifferentPassword789!');
    await resetSubmitBtn.click();
    await expect(resetError).toBeVisible();
    await expect(resetError).toContainText(/do not match/i);

    // ── Test Case 9: Empty New Password ──
    await newPasswordInput.fill('');
    await confirmPasswordInput.fill(NEW_PASSWORD);
    await resetSubmitBtn.click();
    await expect(resetError).toBeVisible();
    await expect(resetError).toContainText(/enter your new password/i);

    // ── Test Case 10: Empty Confirmation Password ──
    await newPasswordInput.fill(NEW_PASSWORD);
    await confirmPasswordInput.fill('');
    await resetSubmitBtn.click();
    await expect(resetError).toBeVisible();
    await expect(resetError).toContainText(/confirm your new password/i);

    // ── Test Case 11: Successful Password Reset ──
    await newPasswordInput.fill(NEW_PASSWORD);
    await confirmPasswordInput.fill(NEW_PASSWORD);
    await resetSubmitBtn.click();

    await expect(resetSuccess).toBeVisible();
    await expect(resetSuccess).toContainText(/successfully/i);

    // Close reset modal
    await page.locator('#back-to-login-from-reset').click();
    await expect(resetModal).toBeHidden();

    // ── Test Case 13: Verify Old Password Fails ──
    page.once('dialog', async dialog => {
      expect(dialog.message()).toContain('Invalid email or password');
      await dialog.accept();
    });
    await page.locator('#email').fill(TEST_EMAIL);
    await page.locator('#password').fill(INITIAL_PASSWORD);
    await page.locator('#login-form button[type="submit"]').click();
    await page.waitForTimeout(1000);
    expect(page.url()).toContain('/login.html');

    // ── Test Case 12: Verify New Password Logs In Successfully ──
    await page.locator('#email').fill(TEST_EMAIL);
    await page.locator('#password').fill(NEW_PASSWORD);
    await page.locator('#login-form button[type="submit"]').click();
    await page.waitForURL('**/dashboard/user-dashboard.html', { timeout: 10000 });
    expect(page.url()).toContain('/dashboard/user-dashboard.html');
  });

  test('3. Invalid, Expired & Reused Recovery Link Handling', async ({ page }) => {
    // ── Test Case 14 & 15: Invalid / Expired Reset Link in URL ──
    // When Supabase link expires or is invalid, Supabase redirects with #error=access_denied&error_code=otp_expired
    await page.goto(`${BASE_URL}/login.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`);
    await page.waitForLoadState('networkidle');

    const forgotModal = page.locator('#forgot-password-modal');
    await expect(forgotModal).toBeVisible();
    const forgotError = page.locator('#forgot-error');
    await expect(forgotError).toBeVisible();
    await expect(forgotError).toContainText(/invalid or has expired/i);

    // ── Test Case 16: Reuse of Already Consumed Supabase Action Link ──
    // Create new recovery link
    const { data: linkData } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: TEST_EMAIL,
      options: { redirectTo: `${BASE_URL}/login.html` }
    });
    const actionLink = linkData.properties.action_link;

    // 1st consumption: navigate and reset
    await page.goto(actionLink);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#reset-password-modal')).toBeVisible();

    await page.locator('#new-password').fill(INITIAL_PASSWORD);
    await page.locator('#confirm-password').fill(INITIAL_PASSWORD);
    await page.locator('#reset-submit-btn').click();
    await expect(page.locator('#reset-success')).toBeVisible();

    // 2nd consumption: attempt to visit same actionLink again
    await page.goto(actionLink);
    await page.waitForLoadState('networkidle');

    // Supabase redirects to #error=access_denied&error_code=otp_expired
    await expect(page.locator('#forgot-password-modal')).toBeVisible();
    await expect(page.locator('#forgot-error')).toContainText(/invalid or has expired/i);
  });

  test('4. Mobile Flow — Responsive Viewport, Forgot Password, Eye Toggles, and Reset Flow', async ({ page }) => {
    // Set mobile viewport (iPhone 14 / modern Android dimensions)
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto(`${BASE_URL}/login.html`);
    await page.waitForLoadState('networkidle');

    // Verify forgot password link on mobile
    const forgotLink = page.locator('#forgot-password-link');
    await expect(forgotLink).toBeVisible();
    await forgotLink.click();

    const forgotModal = page.locator('#forgot-password-modal');
    await expect(forgotModal).toBeVisible();

    // Verify modal elements are well sized and not overflowing horizontally
    const modalBox = await page.locator('#forgot-password-modal > div > div:nth-child(2)').boundingBox();
    expect(modalBox.width).toBeLessThanOrEqual(390);

    // Request reset link on mobile
    await page.locator('#reset-email').fill(TEST_EMAIL);
    await page.locator('#send-reset-btn').click();
    await expect(page.locator('#forgot-message')).toBeVisible();

    // Generate link and open directly on mobile
    const { data: linkData } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: TEST_EMAIL,
      options: { redirectTo: `${BASE_URL}/login.html` }
    });
    await page.goto(linkData.properties.action_link);
    await page.waitForLoadState('networkidle');

    const resetModal = page.locator('#reset-password-modal');
    await expect(resetModal).toBeVisible();

    // Test mobile eye toggle controls
    const newPasswordInput = page.locator('#new-password');
    const confirmPasswordInput = page.locator('#confirm-password');
    await newPasswordInput.fill(NEW_PASSWORD);
    await confirmPasswordInput.fill(NEW_PASSWORD);

    await page.locator('#toggle-reset-new-password').click();
    await expect(newPasswordInput).toHaveAttribute('type', 'text');
    await page.locator('#toggle-reset-new-password').click();
    await expect(newPasswordInput).toHaveAttribute('type', 'password');

    // Submit reset on mobile
    await page.locator('#reset-submit-btn').click();
    await expect(page.locator('#reset-success')).toBeVisible();

    // Close reset modal and log in on mobile
    await page.locator('#back-to-login-from-reset').click();
    await expect(resetModal).toBeHidden();

    await page.locator('#email').fill(TEST_EMAIL);
    await page.locator('#password').fill(NEW_PASSWORD);
    await page.locator('#login-form button[type="submit"]').click();
    await page.waitForURL('**/dashboard/user-dashboard.html', { timeout: 10000 });
    expect(page.url()).toContain('/dashboard/user-dashboard.html');
  });
});
