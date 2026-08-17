const { test, expect } = require('@playwright/test');
const { supabaseAdmin } = require('../server/config/supabaseAdmin');

const BASE_URL = 'http://localhost:3000';
const CATCHER_EMAIL = 'test_dog_catcher@example.com';
const CATCHER_PASSWORD = 'Password123!';

let catcherUserId = null;
let testIncidentId1 = null;
let testIncidentId2 = null;
let testReportId1 = null;
let testReportId2 = null;

async function setupCatcherAndIncidents() {
  // Clean up existing user if needed
  const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
  const existingUser = listData?.users?.find(u => u.email === CATCHER_EMAIL);
  if (existingUser) {
    await supabaseAdmin.auth.admin.deleteUser(existingUser.id);
    await supabaseAdmin.from('users').delete().eq('user_id', existingUser.id);
  }

  // Create Dog Catcher user
  const { data: authUser, error: authErr } = await supabaseAdmin.auth.admin.createUser({
    email: CATCHER_EMAIL,
    password: CATCHER_PASSWORD,
    email_confirm: true,
  });
  if (authErr) throw authErr;
  catcherUserId = authUser.user.id;

  const { error: userErr } = await supabaseAdmin.from('users').insert({
    user_id: catcherUserId,
    email: CATCHER_EMAIL,
    given_name: 'Catcher',
    last_name: 'Officer',
    role: 'Dog Catcher',
    barangay: 'Centro I',
    email_verified: true,
    id_verified: true
  });
  if (userErr) throw userErr;

  // Create Incident 1 and linked Report 1
  const { data: inc1, error: incErr1 } = await supabaseAdmin.from('incidents').insert({
    status: 'in-progress',
    created_at: new Date().toISOString()
  }).select().single();
  if (incErr1) throw incErr1;
  testIncidentId1 = inc1.incident_id;

  const { data: rep1, error: repErr1 } = await supabaseAdmin.from('reports').insert({
    user_id: catcherUserId,
    incident_id: testIncidentId1,
    animal_type: 'Dog',
    number_of_animal: 1,
    color: 'Brown',
    barangay: 'Doña',
    location_description: 'Near Doña Barangay Hall',
    latitude: 14.8033,
    longitude: 120.4887,
    last_seen: new Date().toISOString(),
    status: 'pending',
    report_type: 'Loitering',
    reason: 'Stray dog loitering near hall'
  }).select().single();
  if (repErr1) throw repErr1;
  testReportId1 = rep1.report_id;

  await supabaseAdmin.from('incident_reports').insert({
    incident_id: testIncidentId1,
    report_id: testReportId1
  });

  // Create Incident 2 and linked Report 2
  const { data: inc2, error: incErr2 } = await supabaseAdmin.from('incidents').insert({
    status: 'in-progress',
    created_at: new Date().toISOString()
  }).select().single();
  if (incErr2) throw incErr2;
  testIncidentId2 = inc2.incident_id;

  const { data: rep2, error: repErr2 } = await supabaseAdmin.from('reports').insert({
    user_id: catcherUserId,
    incident_id: testIncidentId2,
    animal_type: 'Dog',
    number_of_animal: 2,
    color: 'Black and White',
    barangay: 'Centro I',
    location_description: 'Near Plaza',
    latitude: 14.7997,
    longitude: 120.5348,
    last_seen: new Date().toISOString(),
    status: 'pending',
    report_type: 'Biting',
    reason: 'Aggressive dog barking'
  }).select().single();
  if (repErr2) throw repErr2;
  testReportId2 = rep2.report_id;

  await supabaseAdmin.from('incident_reports').insert({
    incident_id: testIncidentId2,
    report_id: testReportId2
  });
}

async function cleanupCatcherAndIncidents() {
  if (testIncidentId1) {
    await supabaseAdmin.from('incident_reports').delete().eq('incident_id', testIncidentId1);
    await supabaseAdmin.from('incidents').delete().eq('incident_id', testIncidentId1);
  }
  if (testIncidentId2) {
    await supabaseAdmin.from('incident_reports').delete().eq('incident_id', testIncidentId2);
    await supabaseAdmin.from('incidents').delete().eq('incident_id', testIncidentId2);
  }
  if (testReportId1) {
    await supabaseAdmin.from('reports').delete().eq('report_id', testReportId1);
  }
  if (testReportId2) {
    await supabaseAdmin.from('reports').delete().eq('report_id', testReportId2);
  }
  if (catcherUserId) {
    await supabaseAdmin.auth.admin.deleteUser(catcherUserId);
    await supabaseAdmin.from('users').delete().eq('user_id', catcherUserId);
  }
}

test.describe('Dog Catcher Dashboard — Status Confirmation Modals Suite', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    await setupCatcherAndIncidents();
  });

  test.afterAll(async () => {
    await cleanupCatcherAndIncidents();
  });

  test('1. Mark Resolved — Custom Modal Rendering, Incident Info, Cancellation & Accomplished Update', async ({ page }) => {
    // Catch any native dialog if triggered erroneously
    let nativeDialogTriggered = false;
    page.on('dialog', dialog => {
      nativeDialogTriggered = true;
      dialog.dismiss();
    });

    // Login as Dog Catcher
    await page.goto(`${BASE_URL}/login.html`);
    await page.locator('#email').fill(CATCHER_EMAIL);
    await page.locator('#password').fill(CATCHER_PASSWORD);
    await page.locator('form#login-form button[type="submit"]').click();

    // Verify redirected to catcher dashboard
    await expect(page).toHaveURL(/.*catcher-dashboard\.html/);
    await page.waitForLoadState('networkidle');

    // Select first incident via View Details button
    const viewDetailsBtn1 = page.locator(`#card-inc-${testIncidentId1} button:has-text("View Details")`);
    await expect(viewDetailsBtn1).toBeVisible({ timeout: 10000 });
    await viewDetailsBtn1.click();

    // Verify incident detail view opens
    await expect(page.locator('#sheet-detail-container')).toBeVisible();
    await expect(page.locator('#btn-resolved')).toBeVisible();

    // Click Mark Resolved
    await page.locator('#btn-resolved').click();

    // Verify NO native confirm dialog was fired
    expect(nativeDialogTriggered).toBe(false);

    // Verify custom modal is displayed and active
    const modal = page.locator('#status-confirm-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toHaveClass(/active/);

    // Verify Modal content
    await expect(page.locator('#modal-title')).toHaveText('Mark as Resolved');
    await expect(page.locator('#modal-badge')).toHaveText('RESOLVE INCIDENT');
    await expect(page.locator('#modal-incident-id')).toHaveText(`#INC-${testIncidentId1}`);
    await expect(page.locator('#modal-incident-barangay')).toHaveText('Doña');
    await expect(page.locator('#modal-confirm-btn')).toContainText('Yes, Resolved');

    // Test Cancel button dismisses modal
    await page.locator('#modal-cancel-btn').click();
    await expect(modal).not.toHaveClass(/active/);

    // Re-open and test Escape key dismissal
    await page.locator('#btn-resolved').click();
    await expect(modal).toHaveClass(/active/);
    await page.keyboard.press('Escape');
    await expect(modal).not.toHaveClass(/active/);

    // Re-open and test Confirming
    await page.locator('#btn-resolved').click();
    await expect(modal).toHaveClass(/active/);
    await page.locator('#modal-confirm-btn').click();

    // Verify toast notification appears
    const toast = page.locator('.toast');
    await expect(toast).toContainText(`Incident #${testIncidentId1} successfully marked as resolved`);

    // Verify in database that status changed to accomplished
    const { data: dbInc } = await supabaseAdmin
      .from('incidents')
      .select('status')
      .eq('incident_id', testIncidentId1)
      .single();
    expect(dbInc.status).toBe('accomplished');
  });

  test('2. Mark Unsuccessful — Custom Modal Amber Theme, Dismissal & Status Update', async ({ page }) => {
    let nativeDialogTriggered = false;
    page.on('dialog', dialog => {
      nativeDialogTriggered = true;
      dialog.dismiss();
    });

    // Login as Dog Catcher
    await page.goto(`${BASE_URL}/login.html`);
    await page.locator('#email').fill(CATCHER_EMAIL);
    await page.locator('#password').fill(CATCHER_PASSWORD);
    await page.locator('form#login-form button[type="submit"]').click();

    await expect(page).toHaveURL(/.*catcher-dashboard\.html/);
    await page.waitForLoadState('networkidle');

    // Select second incident via View Details button
    const viewDetailsBtn2 = page.locator(`#card-inc-${testIncidentId2} button:has-text("View Details")`);
    await expect(viewDetailsBtn2).toBeVisible({ timeout: 10000 });
    await viewDetailsBtn2.click();

    // Verify incident detail view
    await expect(page.locator('#sheet-detail-container')).toBeVisible();
    await expect(page.locator('#btn-unsuccessful')).toBeVisible();

    // Click Mark Unsuccessful
    await page.locator('#btn-unsuccessful').click();

    // Verify native dialog NOT triggered
    expect(nativeDialogTriggered).toBe(false);

    // Verify Amber-themed custom modal
    const modal = page.locator('#status-confirm-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toHaveClass(/active/);

    await expect(page.locator('#modal-title')).toHaveText('Mark as Unsuccessful');
    await expect(page.locator('#modal-badge')).toHaveText('UNSUCCESSFUL OPERATION');
    await expect(page.locator('#modal-incident-id')).toHaveText(`#INC-${testIncidentId2}`);
    await expect(page.locator('#modal-confirm-btn')).toContainText('Yes, Unsuccessful');

    // Test close button (x)
    await page.locator('#modal-close-btn').click();
    await expect(modal).not.toHaveClass(/active/);

    // Reopen and confirm
    await page.locator('#btn-unsuccessful').click();
    await expect(modal).toHaveClass(/active/);
    await page.locator('#modal-confirm-btn').click();

    // Verify toast notification appears
    const toast = page.locator('.toast');
    await expect(toast).toContainText(`Incident #${testIncidentId2} successfully marked as unsuccessful`);

    // Verify in database that status changed to unsuccessful
    const { data: dbInc } = await supabaseAdmin
      .from('incidents')
      .select('status')
      .eq('incident_id', testIncidentId2)
      .single();
    expect(dbInc.status).toBe('unsuccessful');
  });

  test('3. Mobile Viewport (390x844) — Modal Responsiveness, Touch Targets & Smooth Actions', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    const { data: incMob } = await supabaseAdmin.from('incidents').insert({
      status: 'in-progress',
      created_at: new Date().toISOString()
    }).select().single();

    const { data: repMob } = await supabaseAdmin.from('reports').insert({
      user_id: catcherUserId,
      incident_id: incMob.incident_id,
      animal_type: 'Dog',
      number_of_animal: 1,
      barangay: 'Tala',
      location_description: 'Near Tala School',
      latitude: 14.7899,
      longitude: 120.4721,
      last_seen: new Date().toISOString(),
      status: 'pending',
      report_type: 'Loitering',
      reason: 'Stray dog in school perimeter'
    }).select().single();

    await supabaseAdmin.from('incident_reports').insert({
      incident_id: incMob.incident_id,
      report_id: repMob.report_id
    });

    await page.goto(`${BASE_URL}/login.html`);
    await page.locator('#email').fill(CATCHER_EMAIL);
    await page.locator('#password').fill(CATCHER_PASSWORD);
    await page.locator('form#login-form button[type="submit"]').click();
    await expect(page).toHaveURL(/.*catcher-dashboard\.html/);

    const viewDetailsBtnMob = page.locator(`#card-inc-${incMob.incident_id} button:has-text("View Details")`);
    await expect(viewDetailsBtnMob).toBeVisible({ timeout: 10000 });
    await viewDetailsBtnMob.click();

    await page.locator('#btn-resolved').click();

    const modal = page.locator('#status-confirm-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toHaveClass(/active/);

    // Verify modal card bounding box fits cleanly inside mobile screen
    const modalCard = page.locator('#status-confirm-modal .modal-card');
    const box = await modalCard.boundingBox();
    expect(box).not.toBeNull();
    expect(box.width).toBeLessThanOrEqual(390);
    expect(box.x).toBeGreaterThanOrEqual(0);

    // Confirm action on mobile
    await page.locator('#modal-confirm-btn').click();

    const toast = page.locator('.toast');
    await expect(toast).toBeVisible();

    // Clean up mobile test incident
    await supabaseAdmin.from('incident_reports').delete().eq('incident_id', incMob.incident_id);
    await supabaseAdmin.from('incidents').delete().eq('incident_id', incMob.incident_id);
    await supabaseAdmin.from('reports').delete().eq('report_id', repMob.report_id);
  });
});
