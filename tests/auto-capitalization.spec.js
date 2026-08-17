const { test, expect } = require('@playwright/test');
const { capitalizeFirst, formatCapitalizedReason } = require('../server/utils/textFormatter');

test.describe('System-wide First-Character Capitalization Tests', () => {

  test('Unit Test: textFormatter utility properly capitalizes only first character', async () => {
    // Basic strings
    expect(capitalizeFirst('black and white')).toBe('Black and white');
    expect(capitalizeFirst('stray dog')).toBe('Stray dog');
    expect(capitalizeFirst('injured')).toBe('Injured');
    expect(capitalizeFirst('aggressive stray dog roaming near market')).toBe('Aggressive stray dog roaming near market');

    // Already capitalized or mixed casing strings
    expect(capitalizeFirst('Black and White')).toBe('Black and White');
    expect(capitalizeFirst('Golden Retriever')).toBe('Golden Retriever');

    // Edge cases
    expect(capitalizeFirst('')).toBe('');
    expect(capitalizeFirst(null)).toBe('');
    expect(capitalizeFirst(undefined)).toBe('');

    // Reason with breed prefixes
    expect(formatCapitalizedReason('[Breed: Aspin] stray dog roaming near market')).toBe('[Breed: Aspin] Stray dog roaming near market');
    expect(formatCapitalizedReason('[Breed: Golden Retriever] friendly lost pet')).toBe('[Breed: Golden Retriever] Friendly lost pet');
    expect(formatCapitalizedReason('chasing pedestrians')).toBe('Chasing pedestrians');
  });

  test('E2E: Resident report submission auto-capitalizes lowercase inputs on blur and submit', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'mock_token');
      localStorage.setItem('user', JSON.stringify({
        user_id: 'mock-user-1',
        role: 'resident',
        id_verified: true
      }));
    });

    await page.goto('http://localhost:3000/reports/report-animal.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#report-form');

    // Fill in lowercase test values
    await page.fill('#primary_color', 'black and white spotted');
    await page.locator('#primary_color').blur();

    const colorVal = await page.inputValue('#primary_color');
    expect(colorVal).toBe('Black and white spotted');

    await page.fill('#reason', 'stray dog roaming near the church plaza');
    await page.locator('#reason').blur();
    const reasonVal = await page.inputValue('#reason');
    expect(reasonVal).toBe('Stray dog roaming near the church plaza');

    await page.fill('#location_description', 'in front of the municipal hall');
    await page.locator('#location_description').blur();
    const locVal = await page.inputValue('#location_description');
    expect(locVal).toBe('In front of the municipal hall');

    await page.fill('#usual_time_seen', 'early morning');
    await page.locator('#usual_time_seen').blur();
    const timeVal = await page.inputValue('#usual_time_seen');
    expect(timeVal).toBe('Early morning');
  });

  test('E2E: Catcher Dashboard renders incident details with first-character capitalization', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'mock_token');
      localStorage.setItem('user', JSON.stringify({
        user_id: 'mock-catcher-1',
        role: 'Dog Catcher',
        email: 'catcher@impawnd.gov.ph'
      }));
    });

    // Mock OSRM driving table API
    await page.route('https://router.project-osrm.org/**', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'Ok',
          distances: [[0, 1500, 2000, 3000]]
        })
      });
    });

    await page.route('**/api/incidents*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          incidents: [
            {
              incident_id: 'inc-test-1234',
              status: 'in-progress',
              created_at: '2026-08-17T10:00:00Z',
              reports: [
                {
                  report_id: 'rep-test-001',
                  animal_type: 'dog',
                  color: 'brown and black',
                  report_type: 'loitering',
                  reason: 'wandering around without collar',
                  barangay: 'Balut',
                  location_description: 'near the chapel',
                  latitude: 14.7985,
                  longitude: 120.5250
                }
              ]
            }
          ]
        })
      });
    });

    await page.goto('http://localhost:3000/dashboard/catcher-dashboard.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#sheet-list-container');

    const card = page.locator('#sheet-list-container .bg-white.border').first();
    await card.waitFor({ state: 'visible' });
    await card.click();

    await page.waitForSelector('#sheet-detail-container:not(.hidden)', { timeout: 4000 });

    const colorText = await page.locator('#detail-animal-color').textContent();
    const reasonText = await page.locator('#detail-reason').textContent();
    const locText = await page.locator('#detail-location-desc').textContent();

    expect(colorText).toBe('Brown and black');
    expect(reasonText).toBe('Wandering around without collar');
    expect(locText).toBe('Near the chapel');
  });

  test('E2E: Admin Report Management renders report case summary with first-character capitalization', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'mock_token');
      localStorage.setItem('user', JSON.stringify({
        user_id: 'mock-admin-1',
        role: 'Admin',
        email: 'admin@impawnd.gov.ph'
      }));
    });

    await page.route('**/api/admin/reports*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          reports: [
            {
              report_id: 'rep-admin-001',
              animal_type: 'cat',
              number_of_animal: 1,
              color: 'ginger orange and white',
              report_type: 'injured stray',
              reason: 'limping on right back leg',
              barangay: 'Apollo',
              location_description: 'behind the public market',
              status: 'pending',
              submitted_at: '2026-08-17T12:00:00Z',
              user: { given_name: 'Maria', last_name: 'Santos' }
            }
          ],
          total: 1
        })
      });
    });

    await page.goto('http://localhost:3000/admin/report-management.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#reports-tbody');

    const detailsBtn = page.locator('#reports-tbody tr').first().locator('button:has-text("Details")');
    await detailsBtn.click();

    await page.waitForSelector('#view-details:not(.hidden)', { timeout: 4000 });

    const colorText = await page.locator('#detail-animal-color').textContent();
    const reasonText = await page.locator('#detail-reason-text').textContent();
    const locText = await page.locator('#detail-location-desc').textContent();

    expect(colorText).toBe('Ginger orange and white');
    expect(reasonText).toBe('Limping on right back leg');
    expect(locText).toBe('Behind the public market');
  });

  test('E2E: Public Animal Catalog renders animal details with first-character capitalization', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'mock_token');
      localStorage.setItem('user', JSON.stringify({
        user_id: 'mock-user-1',
        role: 'resident',
        email: 'resident@gmail.com'
      }));
    });

    await page.route('**/api/profiling/animals*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          animals: [
            {
              id: 'anim-001',
              tag_no: '1',
              dog_cat_no: '1',
              animal_type: 'dog',
              breed: 'aspin mixed breed',
              primary_color: 'white and caramel patches',
              sex: 'female',
              characteristics: 'short tail and floppy ears',
              status: 'adoptable',
              barangay_caught: 'Bayan',
              created_at: '2026-08-10T10:00:00Z'
            }
          ]
        })
      });
    });

    await page.goto('http://localhost:3000/pound/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#dogs-grid');

    const card = page.locator('#dogs-grid .dog-card').first();
    await card.waitFor({ state: 'visible' });

    const viewDetailsBtn = card.locator('button:has-text("View Details")');
    await viewDetailsBtn.click();

    await page.waitForSelector('#dog-modal:not(.hidden)', { timeout: 4000 });

    const breedText = await page.locator('#modal-dog-breed').textContent();
    const sexColorText = await page.locator('#modal-dog-sex-color').textContent();
    const charText = await page.locator('#modal-dog-characteristics').textContent();

    expect(breedText).toBe('Dog — Aspin mixed breed');
    expect(sexColorText).toBe('Female (White and caramel patches)');
    expect(charText).toBe('Short tail and floppy ears');
  });

});
