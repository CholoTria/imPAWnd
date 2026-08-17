const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://localhost:3000';

test.describe('Dog Catcher Incident Details — Visual Design & Layout Suite', () => {

  test.beforeEach(async ({ page }) => {
    // Set mock authentication in localStorage
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'mock_valid_token_dog_catcher');
      localStorage.setItem('user', JSON.stringify({
        user_id: 'mock-catcher-uuid',
        role: 'Dog Catcher',
        email: 'catcher@impawnd.gov.ph',
        given_name: 'Alex',
        last_name: 'Cruz'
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
  });

  test('1. Visual layout, field rendering, and long-text wrapping stability across all detail fields', async ({ page }) => {
    // Mock API response with standard and extreme long text values
    await page.route('**/api/incidents*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          incidents: [
            {
              incident_id: 'inc-41562ef9-8aa8-4794-bc77-b28471245e3c',
              status: 'in-progress',
              severity_level: 'critical',
              created_at: '2026-08-17T10:30:00Z',
              reports: [
                {
                  report_id: 'rep-98765432-1234',
                  animal_type: 'Stray Canine (Medium Mixed Breed)',
                  number_of_animal: 3,
                  color: 'Black and Golden Tan with White Chest Patch',
                  report_type: 'Aggressive Biting Stray (Rabies Suspicion)',
                  reason: 'Extremely aggressive behavior reported by residents. Chasing pedestrians, barking frantically at passing tricycles, and attempting to bite bicyclists along the inner residential alleyways.',
                  barangay: 'Barangay Mulawin / Tala Border Area (Zone 4 Extended Corridor)',
                  location_description: 'Near the old public elementary school blue steel gate across the community basketball court adjacent to the intersection grocery store.',
                  last_seen: '2026-08-17T09:15:00Z',
                  usual_time_seen: '09:15:00',
                  submitted_at: '2026-08-17T09:20:00Z',
                  latitude: 14.7985,
                  longitude: 120.5250,
                  picture_url: 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=800',
                  user: { given_name: 'Maria Cristina', last_name: 'Dela Cruz-Hernandez' }
                }
              ]
            }
          ]
        })
      });
    });

    await page.goto(`${BASE_URL}/dashboard/catcher-dashboard.html`);
    await page.waitForLoadState('domcontentloaded');

    // Click View Details on the incident card
    const viewDetailsBtn = page.locator('button:has-text("View Details")').first();
    await expect(viewDetailsBtn).toBeVisible({ timeout: 10000 });
    await viewDetailsBtn.click();

    // Verify sheet detail container is visible
    const sheetDetail = page.locator('#sheet-detail-container');
    await expect(sheetDetail).toBeVisible();

    // Verify Header and Formatted Incident ID
    await expect(page.locator('#detail-incident-id')).toContainText('#INC-41562EF9');

    // Verify Meta Card info (Reporter, Report No, Severity Badge)
    await expect(page.locator('#detail-reported-by')).toContainText('Maria Cristina Dela Cruz-Hernandez');
    await expect(page.locator('#detail-report-id')).toHaveText('#REP-98765432');
    await expect(page.locator('#detail-severity-badge')).toHaveText('CRITICAL');
    await expect(page.locator('#detail-severity-badge')).toHaveClass(/bg-red-500/);

    // Verify Detail Grid Values render correctly with full content
    await expect(page.locator('#detail-animals-count')).toHaveText('3');
    await expect(page.locator('#detail-animal-type')).toContainText('Stray Canine');
    await expect(page.locator('#detail-animal-color')).toContainText('Black and Golden Tan');
    await expect(page.locator('#detail-report-type')).toContainText('Aggressive Biting');

    // Verify Long Reason and Long Barangay
    await expect(page.locator('#detail-reason')).toContainText('Extremely aggressive behavior reported');
    await expect(page.locator('#detail-barangay')).toContainText('Barangay Mulawin / Tala Border Area');
    await expect(page.locator('#detail-location-desc')).toContainText('Near the old public elementary school');

    // Verify Timestamps
    await expect(page.locator('#detail-last-seen')).toContainText('2026/08/17');
    await expect(page.locator('#detail-usual-time')).toContainText('9:15 AM');

    // Verify single-report hides the redundant report selector
    await expect(page.locator('#report-selector-container')).toBeHidden();

    // Verify action buttons are visible and styled
    await expect(page.locator('#btn-resolved')).toBeVisible();
    await expect(page.locator('#btn-unsuccessful')).toBeVisible();
  });

  test('2. Multi-report aggregation dropdown selector functionality', async ({ page }) => {
    await page.route('**/api/incidents*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          incidents: [
            {
              incident_id: 'inc-multi-report-test-1234',
              status: 'in-progress',
              severity_level: 'high',
              created_at: '2026-08-17T08:00:00Z',
              reports: [
                {
                  report_id: 'rep-aaa-1111',
                  animal_type: 'German Shepherd Mix',
                  number_of_animal: 1,
                  color: 'Tan and Black',
                  report_type: 'Biting',
                  reason: 'Initial report: Biting incident at market.',
                  barangay: 'Centro I',
                  location_description: 'Near Market Stalls',
                  latitude: 14.7950,
                  longitude: 120.5200,
                  submitted_at: '2026-08-17T08:15:00Z'
                },
                {
                  report_id: 'rep-bbb-2222',
                  animal_type: 'German Shepherd Mix',
                  number_of_animal: 2,
                  color: 'Black with Tan Paws',
                  report_type: 'Chasing',
                  reason: 'Secondary report: Second dog spotted chasing cars.',
                  barangay: 'Centro II',
                  location_description: 'Along National Road near Bridge',
                  latitude: 14.7960,
                  longitude: 120.5210,
                  submitted_at: '2026-08-17T08:45:00Z'
                }
              ]
            }
          ]
        })
      });
    });

    await page.goto(`${BASE_URL}/dashboard/catcher-dashboard.html`);
    await page.waitForLoadState('domcontentloaded');

    // Click View Details
    await page.locator('button:has-text("View Details")').first().click();

    // Verify report selector container is VISIBLE when multiple reports exist
    const selectorContainer = page.locator('#report-selector-container');
    await expect(selectorContainer).toBeVisible();

    const selector = page.locator('#report-selector');
    await expect(selector).toBeVisible();

    // Initial report #REP-AAA-1111 loaded
    await expect(page.locator('#detail-report-id')).toHaveText('#REP-AAA-1111');
    await expect(page.locator('#detail-animals-count')).toHaveText('1');
    await expect(page.locator('#detail-barangay')).toHaveText('Centro I');

    // Switch to second report via dropdown
    await selector.selectOption('rep-bbb-2222');

    // Verify details updated to second report
    await expect(page.locator('#detail-report-id')).toHaveText('#REP-BBB-2222');
    await expect(page.locator('#detail-animals-count')).toHaveText('2');
    await expect(page.locator('#detail-barangay')).toHaveText('Centro II');
    await expect(page.locator('#detail-reason')).toHaveText('Secondary report: Second dog spotted chasing cars.');
  });

  test('3. Animal photo inspection & full-screen lightbox modal preview', async ({ page }) => {
    await page.route('**/api/incidents*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          incidents: [
            {
              incident_id: 'inc-photo-lightbox-test',
              status: 'in-progress',
              severity_level: 'medium',
              created_at: '2026-08-17T11:00:00Z',
              reports: [
                {
                  report_id: 'rep-photo-001',
                  animal_type: 'Labrador Retriever',
                  number_of_animal: 1,
                  color: 'Golden Yellow',
                  report_type: 'Loitering',
                  barangay: 'Pantalan Bago',
                  picture_url: 'https://images.unsplash.com/photo-1552053831-71594a27632d?w=800',
                  latitude: 14.7950,
                  longitude: 120.5200
                }
              ]
            }
          ]
        })
      });
    });

    await page.goto(`${BASE_URL}/dashboard/catcher-dashboard.html`);
    await page.waitForLoadState('domcontentloaded');

    // Open detail view
    await page.locator('button:has-text("View Details")').first().click();

    // Verify photo is loaded in preview
    const detailPhoto = page.locator('#detail-photo');
    await expect(detailPhoto).toBeVisible();

    // Click photo to open full-screen lightbox modal
    await detailPhoto.click();

    const lightboxModal = page.locator('#photo-lightbox-modal');
    await expect(lightboxModal).toBeVisible();
    await expect(lightboxModal).toHaveClass(/active/);

    // Verify full-size image and caption inside lightbox
    const lightboxImg = page.locator('#lightbox-img');
    await expect(lightboxImg).toBeVisible();
    await expect(lightboxImg).toHaveAttribute('src', /images\.unsplash\.com/);
    await expect(page.locator('#lightbox-caption')).toContainText('Labrador Retriever');
    await expect(page.locator('#lightbox-caption')).toContainText('Pantalan Bago');

    // Test closing lightbox with close button
    const lightboxCloseBtn = lightboxModal.locator('button[aria-label="Close photo preview"]');
    await lightboxCloseBtn.click();
    await expect(lightboxModal).not.toHaveClass(/active/);

    // Test re-opening and closing with Escape key
    await detailPhoto.click();
    await expect(lightboxModal).toHaveClass(/active/);
    await page.keyboard.press('Escape');
    await expect(lightboxModal).not.toHaveClass(/active/);
  });

  test('4. Status Confirmation Modal with dynamic styling & long landmark text handling', async ({ page }) => {
    await page.route('**/api/incidents*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          incidents: [
            {
              incident_id: 'inc-confirm-modal-test',
              status: 'in-progress',
              severity_level: 'critical',
              created_at: '2026-08-17T12:00:00Z',
              reports: [
                {
                  report_id: 'rep-confirm-001',
                  animal_type: 'Rottweiler',
                  number_of_animal: 1,
                  color: 'Black and Mahogany',
                  barangay: 'Barangay Doña Extended Substation Area',
                  location_description: 'Beside the municipal water pump station behind the covered court',
                  latitude: 14.8033,
                  longitude: 120.4887
                }
              ]
            }
          ]
        })
      });
    });

    await page.goto(`${BASE_URL}/dashboard/catcher-dashboard.html`);
    await page.waitForLoadState('domcontentloaded');

    // Open detail view
    await page.locator('button:has-text("View Details")').first().click();

    // Click Mark Resolved
    await page.locator('#btn-resolved').click();

    const confirmModal = page.locator('#status-confirm-modal');
    await expect(confirmModal).toBeVisible();
    await expect(confirmModal).toHaveClass(/active/);

    // Verify modal header & contents
    await expect(page.locator('#modal-title')).toHaveText('Mark as Resolved');
    await expect(page.locator('#modal-badge')).toHaveText('RESOLVE INCIDENT');
    await expect(page.locator('#modal-incident-id')).toHaveText('#INC-CONFIRM-');
    await expect(page.locator('#modal-incident-barangay')).toContainText('Barangay Doña Extended');
    await expect(page.locator('#modal-incident-landmark')).toContainText('Beside the municipal water pump station');

    // Cancel modal
    await page.locator('#modal-cancel-btn').click();
    await expect(confirmModal).not.toHaveClass(/active/);

    // Click Mark Unsuccessful
    await page.locator('#btn-unsuccessful').click();
    await expect(confirmModal).toHaveClass(/active/);
    await expect(page.locator('#modal-title')).toHaveText('Mark as Unsuccessful');
    await expect(page.locator('#modal-badge')).toHaveText('UNSUCCESSFUL OPERATION');
    await expect(page.locator('#modal-confirm-btn')).toContainText('Yes, Unsuccessful');

    // Close with close icon button
    await page.locator('#modal-close-btn').click();
    await expect(confirmModal).not.toHaveClass(/active/);
  });

  test('5. Responsive Viewports (Mobile: 375x667, Tablet: 768x1024, Desktop: 1280x800)', async ({ page }) => {
    await page.route('**/api/incidents*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          incidents: [
            {
              incident_id: 'inc-responsive-viewport-test',
              status: 'in-progress',
              severity_level: 'high',
              created_at: '2026-08-17T12:00:00Z',
              reports: [
                {
                  report_id: 'rep-resp-001',
                  animal_type: 'Askal / Native Dog',
                  number_of_animal: 2,
                  color: 'Brown and White',
                  report_type: 'Biting',
                  reason: 'Stray dog barking at commuters along highway.',
                  barangay: 'Calero',
                  location_description: 'Near Calero Bridge entrance',
                  latitude: 14.7950,
                  longitude: 120.5200
                }
              ]
            }
          ]
        })
      });
    });

    const viewports = [
      { name: 'Mobile (375x667)', width: 375, height: 667 },
      { name: 'Tablet (768x1024)', width: 768, height: 1024 },
      { name: 'Desktop (1280x800)', width: 1280, height: 800 }
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(`${BASE_URL}/dashboard/catcher-dashboard.html`);
      await page.waitForLoadState('domcontentloaded');

      // Click View Details
      await page.locator('button:has-text("View Details")').first().click();

      // Ensure detail view is visible and interactive
      await expect(page.locator('#sheet-detail-container')).toBeVisible();
      await expect(page.locator('#detail-back-btn')).toBeVisible();
      await expect(page.locator('#btn-resolved')).toBeVisible();
      await expect(page.locator('#btn-unsuccessful')).toBeVisible();

      // Test Back button returns to list view
      await page.locator('#detail-back-btn').click();
      await expect(page.locator('#sheet-detail-container')).toBeHidden();
      await expect(page.locator('#sheet-list-container')).toBeVisible();
    }
  });

  test('6. Auto-capitalization on first character of animal color and reason', async ({ page }) => {
    await page.route('**/api/incidents*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          incidents: [
            {
              incident_id: 'inc-capitalize-test-123',
              status: 'in-progress',
              severity_level: 'medium',
              created_at: '2026-08-17T12:00:00Z',
              reports: [
                {
                  report_id: 'rep-cap-001',
                  animal_type: 'cat',
                  number_of_animal: 1,
                  color: 'gray with white patches',
                  report_type: 'loitering',
                  reason: 'spotted wandering around the grocery store parking lot',
                  barangay: 'Pantalan Bago',
                  location_description: 'near the entrance ramp',
                  latitude: 14.7950,
                  longitude: 120.5200
                }
              ]
            }
          ]
        })
      });
    });

    await page.goto(`${BASE_URL}/dashboard/catcher-dashboard.html`);
    await page.waitForLoadState('domcontentloaded');

    // Click View Details
    await page.locator('button:has-text("View Details")').first().click();

    // Verify auto-capitalization
    await expect(page.locator('#detail-animal-type')).toHaveText('Cat');
    await expect(page.locator('#detail-animal-color')).toHaveText('Gray with white patches');
    await expect(page.locator('#detail-report-type')).toHaveText('Loitering');
    await expect(page.locator('#detail-reason')).toHaveText('Spotted wandering around the grocery store parking lot');
    await expect(page.locator('#detail-location-desc')).toHaveText('Near the entrance ramp');
  });

  test('7. Navigate button triggers navigation on single 1st click and collapses bottom sheet', async ({ page }) => {
    await page.route('**/api/incidents*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          incidents: [
            {
              incident_id: 'inc-single-click-nav-1',
              status: 'in-progress',
              severity_level: 'high',
              created_at: '2026-08-17T12:00:00Z',
              reports: [
                {
                  report_id: 'rep-nav-001',
                  animal_type: 'Stray Dog',
                  number_of_animal: 1,
                  color: 'Brown',
                  report_type: 'Biting',
                  barangay: 'Mulawin',
                  latitude: 14.7950,
                  longitude: 120.5200
                }
              ]
            }
          ]
        })
      });
    });

    await page.goto(`${BASE_URL}/dashboard/catcher-dashboard.html`);
    await page.waitForLoadState('domcontentloaded');

    // Locate the Navigate button on the incident card
    const cardNavBtn = page.locator('#card-inc-inc-single-click-nav-1 button:has-text("Navigate")');
    await expect(cardNavBtn).toBeVisible({ timeout: 10000 });

    // Single click on the Navigate button
    await cardNavBtn.click();

    // Verify Active Navigation Banner is immediately displayed on 1st click
    const activeNavBanner = page.locator('#active-nav-banner');
    await expect(activeNavBanner).toBeVisible();
    await expect(page.locator('#nav-target-title')).toContainText('Incident #INC-SINGLE-C');

    // Verify Card button updates text to 'En Route' on 1st click
    await expect(page.locator('#card-inc-inc-single-click-nav-1 button').first()).toContainText('En Route');

    // Verify bottom sheet collapsed so map and banner are fully visible
    await expect(page.locator('#bottom-sheet')).toHaveClass(/sheet-collapsed/);
  });

  test('8. Collapsed bottom sheet disables internal scrolling and re-enables on expansion', async ({ page }) => {
    await page.route('**/api/incidents*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          incidents: [
            {
              incident_id: 'inc-scroll-test-1',
              status: 'in-progress',
              severity_level: 'low',
              created_at: '2026-08-17T12:00:00Z',
              reports: [{ report_id: 'rep-s-1', animal_type: 'Dog', barangay: 'Wawa', latitude: 14.79, longitude: 120.52 }]
            },
            {
              incident_id: 'inc-scroll-test-2',
              status: 'in-progress',
              severity_level: 'medium',
              created_at: '2026-08-17T12:05:00Z',
              reports: [{ report_id: 'rep-s-2', animal_type: 'Dog', barangay: 'Doña', latitude: 14.80, longitude: 120.51 }]
            }
          ]
        })
      });
    });

    await page.goto(`${BASE_URL}/dashboard/catcher-dashboard.html`);
    await page.waitForLoadState('domcontentloaded');

    const bottomSheet = page.locator('#bottom-sheet');
    const listContainer = page.locator('#sheet-list-container');

    // On initial load, sheet is collapsed
    await expect(bottomSheet).toHaveClass(/sheet-collapsed/);

    // Verify overflow-y is hidden when collapsed (preventing inner incident scrolling)
    const collapsedOverflowY = await listContainer.evaluate(el => window.getComputedStyle(el).overflowY);
    expect(collapsedOverflowY).toBe('hidden');

    // Tap the handle to expand
    await page.locator('#sheet-handle').click();
    await expect(bottomSheet).toHaveClass(/sheet-expanded/);

    // Verify overflow-y is auto when expanded (allowing full scrolling)
    const expandedOverflowY = await listContainer.evaluate(el => window.getComputedStyle(el).overflowY);
    expect(expandedOverflowY).toBe('auto');
  });

});
