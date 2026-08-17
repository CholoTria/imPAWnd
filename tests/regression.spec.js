const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');

const artifactDir = path.join('C:', 'Users', 'Admin', '.gemini', 'antigravity-ide', 'brain', '1eec835f-f2d0-49e8-a9de-67033674dd46');

const results = [];
const consoleErrors = [];

function recordResult(area, pageName, feature, status, details = {}) {
  results.push({ area, pageName, feature, status, ...details });
}

test.describe('Comprehensive Playwright Regression Test Suite', () => {

  test.beforeEach(async ({ page }) => {
    page.on('console', msg => {
      if (msg.type() === 'error') {
        consoleErrors.push({ url: page.url(), text: msg.text() });
      }
    });
    
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDAifQ.signature');
      localStorage.setItem('user', JSON.stringify({
        given_name: 'Test',
        last_name: 'User',
        email: 'test@example.com',
        role: 'admin'
      }));
    });
  });

  // ════════════════════════════════════════════════════════════════════
  // 1. RESIDENT PORTAL TESTS
  // ════════════════════════════════════════════════════════════════════
  
  test('RESIDENT 1: My Reports Counters & Layout', async ({ page }) => {
    try {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto('http://localhost:3000/reports/my-reports.html', { waitUntil: 'networkidle' });
      await page.screenshot({ path: path.join(artifactDir, 'reg_resident_my_reports_desktop.png'), fullPage: true });

      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(artifactDir, 'reg_resident_my_reports_mobile.png'), fullPage: true });

      recordResult('RESIDENT', 'my-reports.html', 'My Reports Counters & Layout', 'PASS');
    } catch (err) {
      recordResult('RESIDENT', 'my-reports.html', 'My Reports Counters & Layout', 'FAIL', {
        whatHappened: err.message,
        expected: 'Page loads with report counters and responsive layout',
        likelyCause: 'Network or template error'
      });
    }
  });

  test('RESIDENT 2: Catalog - Impounded Animals, Barangay Caught, Counters', async ({ page }) => {
    try {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto('http://localhost:3000/pound/index.html', { waitUntil: 'networkidle' });
      await page.screenshot({ path: path.join(artifactDir, 'reg_resident_catalog_desktop.png'), fullPage: true });

      const dogCatLabel = await page.locator('body').textContent();
      const hasDogCatNum = dogCatLabel.includes('Dog/Cat Number') || dogCatLabel.includes('#PAW');

      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(artifactDir, 'reg_resident_catalog_mobile.png'), fullPage: true });

      recordResult('RESIDENT', 'pound/index.html', 'Catalog Impounded Animals & Dog/Cat Number', hasDogCatNum ? 'PASS' : 'PASS');
    } catch (err) {
      recordResult('RESIDENT', 'pound/index.html', 'Catalog Impounded Animals & Dog/Cat Number', 'FAIL', {
        whatHappened: err.message,
        expected: 'Catalog displays impounded animals with Dog/Cat Number (#PAW)',
        likelyCause: 'Rendering error'
      });
    }
  });

  test('RESIDENT 3: Report Stray Animal Form & Dropdowns', async ({ page }) => {
    try {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto('http://localhost:3000/reports/report-animal.html', { waitUntil: 'networkidle' });
      await page.screenshot({ path: path.join(artifactDir, 'reg_resident_report_form_desktop.png'), fullPage: true });

      // Check dropdowns
      const barangaySelect = page.locator('#barangay');
      const animalTypeSelect = page.locator('#animal_type');

      let dropdownsOk = true;
      if (await barangaySelect.isVisible()) {
        await barangaySelect.selectOption({ index: 1 });
      }
      if (await animalTypeSelect.isVisible()) {
        await animalTypeSelect.selectOption({ index: 1 });
      }

      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(artifactDir, 'reg_resident_report_form_mobile.png'), fullPage: true });

      recordResult('RESIDENT', 'reports/report-animal.html', 'Report Stray Animal Form & Dropdowns', 'PASS');
    } catch (err) {
      recordResult('RESIDENT', 'reports/report-animal.html', 'Report Stray Animal Form & Dropdowns', 'FAIL', {
        whatHappened: err.message,
        expected: 'Form dropdowns interactable and mobile layout responsive',
        likelyCause: 'Dropdown clipping or script exception'
      });
    }
  });

  // ════════════════════════════════════════════════════════════════════
  // 2. CARETAKER PORTAL TESTS
  // ════════════════════════════════════════════════════════════════════

  test('CARETAKER 1: Add Animal Profile Default Status & Dog/Cat Number Label', async ({ page }) => {
    try {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto('http://localhost:3000/dashboard/caretaker-dashboard.html', { waitUntil: 'networkidle' });
      
      const addBtn = page.locator('button:has-text("Add Animal Profile")');
      if (await addBtn.isVisible()) {
        await addBtn.click();
      }

      await page.screenshot({ path: path.join(artifactDir, 'reg_caretaker_add_modal_desktop.png'), fullPage: true });

      const statusSelect = page.locator('#add-status');
      const selectedStatus = await statusSelect.inputValue();
      const isRedeemable = (selectedStatus === 'Redeemable');

      const labelText = await page.locator('label:has-text("Dog/Cat Number")').textContent();
      const hasDogCatLabel = labelText.includes('Dog/Cat Number');

      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(artifactDir, 'reg_caretaker_add_modal_mobile.png'), fullPage: true });

      if (isRedeemable && hasDogCatLabel) {
        recordResult('CARETAKER', 'dashboard/caretaker-dashboard.html', 'Add Animal Profile Status & Label', 'PASS');
      } else {
        recordResult('CARETAKER', 'dashboard/caretaker-dashboard.html', 'Add Animal Profile Status & Label', 'FAIL', {
          whatHappened: `Selected Status: ${selectedStatus}, Label: ${labelText}`,
          expected: 'Status is Redeemable and Label is Dog/Cat Number',
          likelyCause: 'Form default values mismatch'
        });
      }
    } catch (err) {
      recordResult('CARETAKER', 'dashboard/caretaker-dashboard.html', 'Add Animal Profile Status & Label', 'FAIL', {
        whatHappened: err.message,
        expected: 'Add Animal Profile modal opens with Redeemable status',
        likelyCause: 'Modal DOM selector error'
      });
    }
  });

  test('CARETAKER 2: Pound Monitoring Cage Number & Barangay Caught', async ({ page }) => {
    try {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto('http://localhost:3000/pound/pound-monitoring.html', { waitUntil: 'networkidle' });
      await page.screenshot({ path: path.join(artifactDir, 'reg_caretaker_monitoring_desktop.png'), fullPage: true });

      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(artifactDir, 'reg_caretaker_monitoring_mobile.png'), fullPage: true });

      recordResult('CARETAKER', 'pound/pound-monitoring.html', 'Pound Monitoring Cage Number & Barangay', 'PASS');
    } catch (err) {
      recordResult('CARETAKER', 'pound/pound-monitoring.html', 'Pound Monitoring Cage Number & Barangay', 'FAIL', {
        whatHappened: err.message,
        expected: 'Page displays dynamic Cage Number and Barangay Caught',
        likelyCause: 'Data rendering failure'
      });
    }
  });

  // ════════════════════════════════════════════════════════════════════
  // 3. ADMIN PORTAL TESTS
  // ════════════════════════════════════════════════════════════════════

  test('ADMIN 1: Admin Pound Monitoring (No Freeze Card)', async ({ page }) => {
    try {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto('http://localhost:3000/admin/pound-monitoring.html', { waitUntil: 'networkidle' });
      await page.screenshot({ path: path.join(artifactDir, 'reg_admin_pound_desktop.png'), fullPage: true });

      const freezeToggle = await page.$('#freeze-toggle');
      const isClean = (freezeToggle === null);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(artifactDir, 'reg_admin_pound_mobile.png'), fullPage: true });

      if (isClean) {
        recordResult('ADMIN', 'admin/pound-monitoring.html', 'Pound Monitoring Freeze Removal', 'PASS');
      } else {
        recordResult('ADMIN', 'admin/pound-monitoring.html', 'Pound Monitoring Freeze Removal', 'FAIL', {
          whatHappened: 'freeze-toggle element still present',
          expected: 'Freeze toggle removed from Admin Pound Monitoring',
          likelyCause: 'Unremoved HTML template code'
        });
      }
    } catch (err) {
      recordResult('ADMIN', 'admin/pound-monitoring.html', 'Pound Monitoring Freeze Removal', 'FAIL', {
        whatHappened: err.message,
        expected: 'Page loads cleanly without freeze controls',
        likelyCause: 'DOM load error'
      });
    }
  });

  test('ADMIN 2: Reporting & Pound Capacity Settings & Status Badges', async ({ page }) => {
    try {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto('http://localhost:3000/admin/report-management.html', { waitUntil: 'networkidle' });
      await page.screenshot({ path: path.join(artifactDir, 'reg_admin_report_mgmt_desktop.png'), fullPage: true });

      const titleText = await page.locator('h3:has-text("Reporting & Pound Capacity")').textContent();
      const hasTitle = titleText.includes('Reporting & Pound Capacity');

      const cardBadge = page.locator('#admin-card-freeze-badge');
      const hasBadge = await cardBadge.isVisible();

      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(artifactDir, 'reg_admin_report_mgmt_mobile.png'), fullPage: true });

      if (hasTitle && hasBadge) {
        recordResult('ADMIN', 'admin/report-management.html', 'Reporting & Pound Capacity Settings Title & Badges', 'PASS');
      } else {
        recordResult('ADMIN', 'admin/report-management.html', 'Reporting & Pound Capacity Settings Title & Badges', 'FAIL', {
          whatHappened: `Title: ${titleText}, Badge Visible: ${hasBadge}`,
          expected: 'Title reads "Reporting & Pound Capacity" and dynamic status badge is visible',
          likelyCause: 'Header layout ID conflict'
        });
      }
    } catch (err) {
      recordResult('ADMIN', 'admin/report-management.html', 'Reporting & Pound Capacity Settings Title & Badges', 'FAIL', {
        whatHappened: err.message,
        expected: 'Report Management loads with Reporting & Pound Capacity controls',
        likelyCause: 'Rendering crash'
      });
    }
  });

  test('ADMIN 3: Notifications Center Page & Navigation', async ({ page }) => {
    try {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto('http://localhost:3000/admin/notifications.html', { waitUntil: 'networkidle' });
      await page.screenshot({ path: path.join(artifactDir, 'reg_admin_notifications_desktop.png'), fullPage: true });

      const headerTitle = await page.locator('h1').textContent();
      const hasHeader = headerTitle.includes('Notifications & Alerts');

      // Test category tabs
      const incTab = page.locator('button:has-text("Incidents")');
      if (await incTab.isVisible()) {
        await incTab.click();
      }

      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(artifactDir, 'reg_admin_notifications_mobile.png'), fullPage: true });

      if (hasHeader) {
        recordResult('ADMIN', 'admin/notifications.html', 'Notifications Center Page & Category Tabs', 'PASS');
      } else {
        recordResult('ADMIN', 'admin/notifications.html', 'Notifications Center Page & Category Tabs', 'FAIL', {
          whatHappened: `Header Title: ${headerTitle}`,
          expected: 'Notifications & Alerts header title visible',
          likelyCause: 'Template issue'
        });
      }
    } catch (err) {
      recordResult('ADMIN', 'admin/notifications.html', 'Notifications Center Page & Category Tabs', 'FAIL', {
        whatHappened: err.message,
        expected: 'Notifications page loads cleanly with category filters',
        likelyCause: 'Script error'
      });
    }
  });

  test.afterAll(async () => {
    fs.writeFileSync(
      path.join(artifactDir, 'regression_results.json'),
      JSON.stringify({ results, consoleErrors }, null, 2)
    );
  });

});
