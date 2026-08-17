const { test, expect } = require('@playwright/test');
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

const BASE_URL = 'http://localhost:3000';
const TEST_EMAIL = 'test_dona_resident@example.com';
const TEST_PASSWORD = 'Password123!';

async function setupTestUser() {
  const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
  const existingUser = listData?.users?.find(u => u.email === TEST_EMAIL);
  if (existingUser) {
    await supabaseAdmin.from('reports').delete().eq('user_id', existingUser.id);
    await supabaseAdmin.auth.admin.deleteUser(existingUser.id);
    await supabaseAdmin.from('users').delete().eq('user_id', existingUser.id);
  }

  const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  if (authError) throw authError;

  const { error: dbError } = await supabaseAdmin.from('users').insert({
    user_id: authUser.user.id,
    email: TEST_EMAIL,
    given_name: 'DonaTester',
    last_name: 'Resident',
    role: 'Resident',
    barangay: 'Doña',
    email_verified: true,
    id_verified: true
  });
  if (dbError) throw dbError;

  return authUser.user.id;
}

async function cleanupTestData() {
  const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
  const existingUser = listData?.users?.find(u => u.email === TEST_EMAIL);
  if (existingUser) {
    await supabaseAdmin.from('reports').delete().eq('user_id', existingUser.id);
    await supabaseAdmin.auth.admin.deleteUser(existingUser.id);
    await supabaseAdmin.from('users').delete().eq('user_id', existingUser.id);
  }
}

test.describe('Resident Report Stray Animal — Barangay Doña Selection and Submission Suite', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    await setupTestUser();
  });

  test.afterAll(async () => {
    await cleanupTestData();
  });

  test('1. Desktop — Search, Distinct Doña vs Doña Francisca, Selection, Map Pinning & Submission', async ({ page }) => {
    test.setTimeout(60000);
    // 1. Login
    await page.goto(`${BASE_URL}/login.html`);
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard/user-dashboard.html');

    // 2. Navigate to Report Animal page
    await page.goto(`${BASE_URL}/reports/report-animal.html`);
    await page.waitForLoadState('networkidle');

    // 3. Test Barangay Dropdown Search & Distinctness
    const bgyDropdownBtn = page.locator('#barangay-dropdown-btn');
    await bgyDropdownBtn.click();
    const searchInput = page.locator('#barangay-search-input');
    await expect(searchInput).toBeVisible();

    // Verify searching 'Doña Francisca' (Balanga) returns no match because only Orani barangays are allowed
    await searchInput.fill('Doña Francisca');
    const noMatchText = page.locator('#barangay-options-list');
    await expect(noMatchText).toContainText('No barangay found matching "Doña Francisca"');

    // Verify searching 'dona' (case/diacritic insensitive) finds the distinct 'Doña' barangay
    await searchInput.fill('dona');
    const donaBtn = page.locator('#barangay-options-list button[data-value="Doña"]');
    await expect(donaBtn).toBeVisible();
    await expect(donaBtn).toContainText('Doña');

    // Click Doña to select it
    await donaBtn.click();
    await expect(page.locator('#barangay')).toHaveValue('Doña');
    await expect(page.locator('#barangay-badge-text')).toHaveText('Doña');

    // Verify map auto-pinned to Doña coordinates [14.8033, 120.4887]
    const latInput = page.locator('#latitude');
    const lngInput = page.locator('#longitude');
    await expect(latInput).toHaveValue('14.803300');
    await expect(lngInput).toHaveValue('120.488700');

    // 4. Fill in remaining required report fields
    // Select Animal Type: Dog
    await page.locator('#animal-type-dropdown-btn').click();
    await page.locator('.animal-type-opt-btn[data-value="Dog"]').click();

    // Select Report Type: Loitering
    await page.locator('#report-type-dropdown-btn').click();
    await page.locator('.report-type-opt-btn[data-value="Loitering"]').click();

    await page.locator('#reason').fill('Stray dog roaming around barangay Doña street');
    await page.locator('#last_seen').fill(new Date().toISOString().slice(0, 16));
    await page.locator('#location_description').fill('Near Doña Barangay Hall');

    // 5. Submit Report
    const submitBtn = page.locator('#submit-btn');
    await submitBtn.click();

    // Verify success toast appears
    const successToast = page.locator('.toast').filter({ hasText: 'Report Submitted' });
    await expect(successToast.first()).toBeVisible({ timeout: 10000 });

    // 6. Verify in Supabase DB that the saved report has exact barangay 'Doña' and NOT 'Doña Francisca'
    const { data: userData } = await supabaseAdmin.from('users').select('user_id').eq('email', TEST_EMAIL).single();
    const { data: savedReports, error: repErr } = await supabaseAdmin
      .from('reports')
      .select('*')
      .eq('user_id', userData.user_id)
      .order('submitted_at', { ascending: false });

    expect(repErr).toBeNull();
    expect(savedReports.length).toBeGreaterThanOrEqual(1);
    const latestReport = savedReports[0];
    expect(latestReport.barangay).toBe('Doña');
    expect(latestReport.barangay).not.toBe('Doña Francisca');
    expect(latestReport.barangay).not.toBe('Doña (Doña Francisca)');
  });

  test('2. My Reports View — Displays Barangay Doña Accurately on Cards & Detail Modal', async ({ page }) => {
    test.setTimeout(60000);
    // 1. Ensure user is logged in
    await page.goto(`${BASE_URL}/login.html`);
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard/user-dashboard.html');

    // 2. Navigate to My Reports page
    await page.goto(`${BASE_URL}/reports/my-reports.html`);
    await page.waitForLoadState('networkidle');

    // 3. Locate the submitted report card with Doña
    const reportCard = page.locator('.report-card').first();
    await expect(reportCard).toBeVisible();
    await expect(reportCard).toContainText('Doña');
    await expect(reportCard).not.toContainText('Doña Francisca');

    // 4. Click report card to open detail modal
    await reportCard.click();
    const modal = page.locator('#report-details-modal');
    await expect(modal).toBeVisible();

    const modalBarangay = page.locator('#modal-barangay');
    await expect(modalBarangay).toHaveText('Doña');
    await expect(modalBarangay).not.toHaveText('Doña Francisca');
  });

  test('3. Verification of Other Barangays — Centro I, Centro II, and Tala', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto(`${BASE_URL}/login.html`);
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard/user-dashboard.html');

    // Navigate to Report Animal page
    await page.goto(`${BASE_URL}/reports/report-animal.html`);
    await page.waitForLoadState('networkidle');

    const testBarangays = [
      { name: 'Centro I', expectedLat: '14.800900', expectedLng: '120.536500' },
      { name: 'Centro II', expectedLat: '14.801400', expectedLng: '120.539200' },
      { name: 'Tala', expectedLat: '14.754300', expectedLng: '120.430100' }
    ];

    for (const bgy of testBarangays) {
      await page.locator('#barangay-dropdown-btn').click();
      await page.locator('#barangay-search-input').fill(bgy.name);
      const bgyBtn = page.locator(`#barangay-options-list button[data-value="${bgy.name}"]`);
      await expect(bgyBtn).toBeVisible();
      await bgyBtn.click();

      await expect(page.locator('#barangay')).toHaveValue(bgy.name);
      await expect(page.locator('#latitude')).toHaveValue(bgy.expectedLat);
      await expect(page.locator('#longitude')).toHaveValue(bgy.expectedLng);
    }
  });

  test('4. Mobile Viewport (390x844) — Doña Selection, Responsiveness & Submission', async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 390, height: 844 });

    // 1. Login on mobile
    await page.goto(`${BASE_URL}/login.html`);
    await page.fill('#email', TEST_EMAIL);
    await page.fill('#password', TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard/user-dashboard.html');

    // 2. Go to Report Animal
    await page.goto(`${BASE_URL}/reports/report-animal.html`);
    await page.waitForLoadState('networkidle');

    // Verify zero horizontal scroll
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 2);

    // 3. Open barangay dropdown
    await page.locator('#barangay-dropdown-btn').click();
    await page.locator('#barangay-search-input').fill('Doña');
    const donaBtn = page.locator('#barangay-options-list button[data-value="Doña"]');
    await expect(donaBtn).toBeVisible();
    await donaBtn.click();

    await expect(page.locator('#barangay')).toHaveValue('Doña');
    await expect(page.locator('#barangay-badge-text')).toHaveText('Doña');

    // Fill form
    await page.locator('#animal-type-dropdown-btn').click();
    await page.locator('.animal-type-opt-btn[data-value="Cat"]').click();

    await page.locator('#report-type-dropdown-btn').click();
    await page.locator('.report-type-opt-btn[data-value="Loitering"]').click();

    await page.locator('#reason').fill('Mobile test report in barangay Doña');
    await page.locator('#last_seen').fill(new Date().toISOString().slice(0, 16));
    await page.locator('#location_description').fill('Mobile test landmark');

    // Submit via mobile button
    const submitBtn = page.locator('#mobile-submit-btn');
    await submitBtn.click();

    // Verify toast
    const successToast = page.locator('.toast').filter({ hasText: 'Report Submitted' });
    await expect(successToast.first()).toBeVisible({ timeout: 10000 });
  });
});
