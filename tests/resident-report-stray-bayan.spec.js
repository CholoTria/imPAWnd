const { test, expect } = require('@playwright/test');
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

const BASE_URL = 'http://localhost:3000';
const TEST_EMAIL = 'test_bayan_resident@example.com';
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
    given_name: 'BayanTester',
    last_name: 'Resident',
    role: 'Resident',
    barangay: 'Bayan',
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

test.describe('Resident Report Stray Animal — Barangay Bayan (Poblacion) Suite', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    await setupTestUser();
  });

  test.afterAll(async () => {
    await cleanupTestData();
  });

  test('1. Search, Select Bayan (Poblacion), Map Pinning & Successful Submission', async ({ page }) => {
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

    // 3. Test Barangay Dropdown Search for Poblacion / Bayan
    const bgyDropdownBtn = page.locator('#barangay-dropdown-btn');
    await bgyDropdownBtn.click();
    const searchInput = page.locator('#barangay-search-input');
    await expect(searchInput).toBeVisible();

    // Verify searching 'poblacion' finds 'Bayan (Poblacion)'
    await searchInput.fill('poblacion');
    const bayanBtn = page.locator('#barangay-options-list button[data-value="Bayan (Poblacion)"]');
    await expect(bayanBtn).toBeVisible();
    await expect(bayanBtn).toContainText('Bayan (Poblacion)');

    // Click Bayan (Poblacion) to select it
    await bayanBtn.click();
    await expect(page.locator('#barangay-badge-text')).toHaveText('Bayan (Poblacion)');

    // Verify map auto-pinned to Bayan coordinates [14.7986, 120.5332]
    const latInput = page.locator('#latitude');
    const lngInput = page.locator('#longitude');
    await expect(latInput).toHaveValue('14.798600');
    await expect(lngInput).toHaveValue('120.533200');

    // 4. Fill in remaining required report fields
    await page.locator('#animal-type-dropdown-btn').click();
    await page.locator('.animal-type-opt-btn[data-value="Dog"]').click();

    await page.locator('#report-type-dropdown-btn').click();
    await page.locator('.report-type-opt-btn[data-value="Loitering"]').click();

    await page.locator('#reason').fill('Stray dog roaming around Bayan Poblacion market plaza');
    await page.locator('#last_seen').fill(new Date().toISOString().slice(0, 16));
    await page.locator('#location_description').fill('Near Orani Plaza / Bayan Municipal Hall');

    // 5. Submit Report
    const submitBtn = page.locator('#submit-btn');
    await submitBtn.click();

    // Verify success toast appears
    const successToast = page.locator('.toast').filter({ hasText: 'Report Submitted' });
    await expect(successToast.first()).toBeVisible({ timeout: 10000 });

    // 6. Verify in Supabase DB that the saved report has valid barangay and succeeded without constraint errors
    const { data: userData } = await supabaseAdmin.from('users').select('user_id').eq('email', TEST_EMAIL).single();
    const { data: savedReports, error: repErr } = await supabaseAdmin
      .from('reports')
      .select('*')
      .eq('user_id', userData.user_id)
      .order('submitted_at', { ascending: false });

    expect(repErr).toBeNull();
    expect(savedReports.length).toBeGreaterThanOrEqual(1);
    const latestReport = savedReports[0];
    expect(latestReport.barangay).toBe('Bayan');
    expect(latestReport.reason).toContain('Bayan Poblacion');
  });
});
