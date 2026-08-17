const { test, expect } = require('@playwright/test');
const path = require('path');

const artifactDir = path.join('C:', 'Users', 'Admin', '.gemini', 'antigravity-ide', 'brain', '1eec835f-f2d0-49e8-a9de-67033674dd46');

test.describe('Admin UI Visual Verification', () => {

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDAifQ.signature');
      localStorage.setItem('user', JSON.stringify({ given_name: 'Admin', last_name: 'User', role: 'admin' }));
    });
  });

  test('1. Pound Monitoring - Desktop (1920x1080)', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('http://localhost:3000/admin/pound-monitoring.html', { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(artifactDir, 'pound_monitoring_desktop.png'), fullPage: true });
    const freezeToggle = await page.$('#freeze-toggle');
    expect(freezeToggle).toBeNull();
  });

  test('2. Pound Monitoring - Mobile (390x844)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:3000/admin/pound-monitoring.html', { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(artifactDir, 'pound_monitoring_mobile.png'), fullPage: true });
  });

  test('3. Reporting & Pound Capacity - Desktop (1920x1080)', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('http://localhost:3000/admin/report-management.html', { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(artifactDir, 'report_management_desktop.png'), fullPage: true });
    const content = await page.content();
    expect(content).toContain('Reporting &amp; Pound Capacity');
  });

  test('4. Reporting & Pound Capacity - Mobile (390x844)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:3000/admin/report-management.html', { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(artifactDir, 'report_management_mobile.png'), fullPage: true });
  });

  test('5. Admin Notifications - Desktop (1920x1080)', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('http://localhost:3000/admin/notifications.html', { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(artifactDir, 'notifications_desktop.png'), fullPage: true });
  });

  test('6. Admin Notifications - Mobile (390x844)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:3000/admin/notifications.html', { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(artifactDir, 'notifications_mobile.png'), fullPage: true });
  });

});
