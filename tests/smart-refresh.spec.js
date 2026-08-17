const { test, expect } = require('@playwright/test');

test.describe('Smart Auto-Refresh Architecture Tests', () => {

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'mock_token');
      localStorage.setItem('user', JSON.stringify({
        user_id: 'mock-user-uuid',
        role: 'Resident',
        email: 'user@impawnd.gov.ph',
        given_name: 'Maria',
        last_name: 'Santos'
      }));
    });
  });

  test('1. SmartRefresh library initializes, detects changes, and ignores duplicate data', async ({ page }) => {
    await page.goto('http://localhost:3000/reports/my-reports.html', { waitUntil: 'domcontentloaded' });
    
    // Evaluate SmartRefresh in browser context
    const hasSmartRefresh = await page.evaluate(() => typeof window.SmartRefresh !== 'undefined');
    expect(hasSmartRefresh).toBe(true);

    const testResult = await page.evaluate(() => {
      const SR = window.SmartRefresh;
      const initialReports = [
        { report_id: 'rep-1', status: 'pending', animal_type: 'dog' },
        { report_id: 'rep-2', status: 'in_progress', animal_type: 'cat' }
      ];

      // First check should report changed (new data)
      const firstCheck = SR.hasDataChanged('test_channel', initialReports);

      // Duplicate data should report FALSE (no change)
      const duplicateReports = [
        { report_id: 'rep-1', status: 'pending', animal_type: 'dog' },
        { report_id: 'rep-2', status: 'in_progress', animal_type: 'cat' }
      ];
      const secondCheck = SR.hasDataChanged('test_channel', duplicateReports);

      // Mutated data should report TRUE (data changed)
      const updatedReports = [
        { report_id: 'rep-1', status: 'resolved', animal_type: 'dog' },
        { report_id: 'rep-2', status: 'in_progress', animal_type: 'cat' }
      ];
      const thirdCheck = SR.hasDataChanged('test_channel', updatedReports);

      return { firstCheck, secondCheck, thirdCheck };
    });

    expect(testResult.firstCheck).toBe(true);
    expect(testResult.secondCheck).toBe(false);
    expect(testResult.thirdCheck).toBe(true);
  });

  test('2. Resident My Reports: Preserves search filter, active dropdowns, and open modal on live update', async ({ page }) => {
    let reportsFeed = [
      {
        report_id: 'rep-test-alpha',
        animal_type: 'Dog',
        number_of_animal: 1,
        color: 'Brown',
        report_type: 'Loitering Stray',
        reason: 'Roaming near market plaza',
        barangay: 'Bayan',
        location_description: 'Near municipal hall',
        status: 'pending',
        submitted_at: new Date().toISOString()
      },
      {
        report_id: 'rep-test-beta',
        animal_type: 'Cat',
        number_of_animal: 1,
        color: 'Calico',
        report_type: 'Injured Animal',
        reason: 'Limping on right front leg',
        barangay: 'Centro I',
        location_description: 'Behind grocery store',
        status: 'in_progress',
        submitted_at: new Date().toISOString()
      }
    ];

    await page.route('**/api/reports/my-reports*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ reports: reportsFeed })
      });
    });

    await page.goto('http://localhost:3000/reports/my-reports.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#reports-container');

    // Fill in search input
    await page.fill('#search-input', 'municipal');
    const searchValBefore = await page.inputValue('#search-input');
    expect(searchValBefore).toBe('municipal');

    // Open detail modal for alpha
    await page.locator('.report-card').first().click();
    await page.waitForSelector('#report-details-modal:not(.hidden)', { timeout: 4000 });

    const modalTitle = await page.locator('#modal-tracking-id').textContent();
    expect(modalTitle).toContain('REP-');

    // Trigger a live data update via SmartRefresh without closing modal
    reportsFeed.push({
      report_id: 'rep-test-gamma',
      animal_type: 'Dog',
      number_of_animal: 2,
      color: 'White',
      report_type: 'Loitering Stray',
      reason: 'Two stray dogs near playground',
      barangay: 'Tala',
      location_description: 'Near basketball court',
      status: 'pending',
      submitted_at: new Date().toISOString()
    });

    await page.evaluate(() => {
      if (window.SmartRefresh) {
        window.SmartRefresh.notify('reports');
      }
    });

    await page.waitForTimeout(600);

    // Verify modal remains OPEN and search input value is PRESERVED
    const modalIsOpen = await page.locator('#report-details-modal').isVisible();
    expect(modalIsOpen).toBe(true);

    const searchValAfter = await page.inputValue('#search-input');
    expect(searchValAfter).toBe('municipal');
  });

  test('3. Admin Report Management: Retains active filters and pagination on live update', async ({ page }) => {
    let adminReports = [];
    for (let i = 1; i <= 15; i++) {
      adminReports.push({
        report_id: `rep-admin-${i}`,
        animal_type: i % 2 === 0 ? 'Dog' : 'Cat',
        number_of_animal: 1,
        color: 'Black',
        report_type: 'Loitering Stray',
        reason: `Report ${i} remarks`,
        barangay: 'Bayan',
        location_description: `Location ${i}`,
        status: i > 5 ? 'verified' : 'pending',
        submitted_at: new Date().toISOString(),
        user: { given_name: 'Resident', last_name: String(i) }
      });
    }

    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'mock_token');
      localStorage.setItem('user', JSON.stringify({
        user_id: 'mock-admin-uuid',
        role: 'Admin',
        email: 'admin@impawnd.gov.ph',
        given_name: 'Admin',
        last_name: 'Officer'
      }));
    });

    await page.route('**/api/admin/reports*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ reports: adminReports, total: adminReports.length })
      });
    });

    await page.goto('http://localhost:3000/admin/report-management.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#reports-tbody');

    // Go to Page 2
    const page2Btn = page.locator('#reports-pagination button:has-text("2")');
    if (await page2Btn.isVisible()) {
      await page2Btn.click();
      await page.waitForTimeout(300);

      // Verify active page is 2
      const activeBtnText = await page.locator('#reports-pagination .bg-blue-900').textContent();
      expect(activeBtnText).toBe('2');

      // Trigger SmartRefresh event
      await page.evaluate(() => {
        if (window.SmartRefresh) {
          window.SmartRefresh.notify('reports');
        }
      });
      await page.waitForTimeout(600);

      // Verify page stays on Page 2 without jumping back to 1
      const activeBtnAfter = await page.locator('#reports-pagination .bg-blue-900').textContent();
      expect(activeBtnAfter).toBe('2');
    }
  });

  test('4. Dog Catcher side remains untouched and fully operational', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'mock_token');
      localStorage.setItem('user', JSON.stringify({
        user_id: 'mock-catcher-uuid',
        role: 'Dog Catcher',
        email: 'catcher@impawnd.gov.ph'
      }));
    });

    await page.route('https://router.project-osrm.org/**', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'Ok', distances: [[0, 1000]] })
      });
    });

    await page.goto('http://localhost:3000/dashboard/catcher-dashboard.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#sheet-list-container');
    
    const sheetContainer = await page.locator('#sheet-list-container').isVisible();
    expect(sheetContainer).toBe(true);
  });

});
