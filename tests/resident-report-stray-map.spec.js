// @ts-check
import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:3000';

test.describe('Resident Report Stray Animal — Map & Coverage Boundary Restrictions', () => {

  test('1. Desktop Map View — Tala Selection & Multi-point Tala Location Allowance', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.goto(`${BASE_URL}/reports/report-animal.html`);
    await page.waitForLoadState('networkidle');

    // Verify map canvas exists and is visible
    const mapEl = page.locator('#report-map');
    await expect(mapEl).toBeVisible();

    // 1. Verify Selecting Barangay "Tala" in the dropdown places the marker at Tala coordinates without clamping
    const bgyBtn = page.locator('#barangay-dropdown-btn');
    await bgyBtn.click();
    const talaOption = page.locator('.bgy-opt-btn[data-value="Tala"]');
    await expect(talaOption).toBeVisible();
    await talaOption.click();

    // Verify hidden input & badge text
    await expect(page.locator('#barangay')).toHaveValue('Tala');
    await expect(page.locator('#barangay-badge-text')).toHaveText('Tala');

    // Verify latitude & longitude inputs reflect Tala coordinates [14.7543, 120.4301]
    await expect(page.locator('#latitude')).toHaveValue('14.754300');
    await expect(page.locator('#longitude')).toHaveValue('120.430100');

    // Verify no "Restricted Area" warning toast appeared
    const toast = page.locator('#toast-container');
    await expect(toast).not.toContainText('Restricted Area');

    // 2. Test programmatically triggering map clicks across multiple areas of Barangay Tala
    // A. Tala Center
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.7543, 120.4301) });
    });
    await expect(page.locator('#latitude')).toHaveValue('14.754300');
    await expect(page.locator('#longitude')).toHaveValue('120.430100');
    await expect(toast).not.toContainText('Restricted Area');

    // B. Tala North (near Pag-asa boundary)
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.7650, 120.4350) });
    });
    await expect(page.locator('#latitude')).toHaveValue('14.765000');
    await expect(page.locator('#longitude')).toHaveValue('120.435000');
    await expect(toast).not.toContainText('Restricted Area');

    // C. Tala East (Mulawin / Pag-asa side)
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.7580, 120.4450) });
    });
    await expect(page.locator('#latitude')).toHaveValue('14.758000');
    await expect(page.locator('#longitude')).toHaveValue('120.445000');

    // D. Tala West (Forest slopes)
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.7500, 120.4050) });
    });
    await expect(page.locator('#latitude')).toHaveValue('14.750000');
    await expect(page.locator('#longitude')).toHaveValue('120.405000');

    // E. Tala South (Mount Natib approach)
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.7400, 120.4150) });
    });
    await expect(page.locator('#latitude')).toHaveValue('14.740000');
    await expect(page.locator('#longitude')).toHaveValue('120.415000');

    // F. Tala South-West
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.7380, 120.4100) });
    });
    await expect(page.locator('#latitude')).toHaveValue('14.738000');
    await expect(page.locator('#longitude')).toHaveValue('120.410000');
  });

  test('2. Boundary Preservation — Non-Orani Areas are Strictly Restricted', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.goto(`${BASE_URL}/reports/report-animal.html`);
    await page.waitForLoadState('networkidle');

    const toast = page.locator('#toast-container');

    // 1. Click in Samal (South of Orani) -> should be restricted
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.7670, 120.5420) });
    });
    await expect(toast).toContainText('Restricted Area');
    await expect(toast).toContainText('Please select a location inside Orani, Bataan');

    // Wait for toast to fade
    await page.waitForTimeout(1000);

    // 2. Click in Hermosa (North of Orani) -> should be restricted
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.8320, 120.5000) });
    });
    await expect(toast).toContainText('Restricted Area');

    // 3. Click in Manila Bay (East of Orani) -> should be restricted
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.8000, 120.6000) });
    });
    await expect(toast).toContainText('Restricted Area');

    // 4. Click in Morong (Far West) -> should be restricted
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.6800, 120.2800) });
    });
    await expect(toast).toContainText('Restricted Area');
  });

  test('3. Verification of Other Barangays & Centro I / Centro II Separation', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.goto(`${BASE_URL}/reports/report-animal.html`);
    await page.waitForLoadState('networkidle');

    // Select Centro I
    await page.locator('#barangay-dropdown-btn').click();
    await page.locator('.bgy-opt-btn[data-value="Centro I"]').click();
    await expect(page.locator('#latitude')).toHaveValue('14.800900');
    await expect(page.locator('#longitude')).toHaveValue('120.536500');

    // Select Centro II
    await page.locator('#barangay-dropdown-btn').click();
    await page.locator('.bgy-opt-btn[data-value="Centro II"]').click();
    await expect(page.locator('#latitude')).toHaveValue('14.801400');
    await expect(page.locator('#longitude')).toHaveValue('120.539200');

    // Select Pag-asa
    await page.locator('#barangay-dropdown-btn').click();
    await page.locator('.bgy-opt-btn[data-value="Pag-asa"]').click();
    await expect(page.locator('#latitude')).toHaveValue('14.769100');
    await expect(page.locator('#longitude')).toHaveValue('120.452400');

    // Select Sibul
    await page.locator('#barangay-dropdown-btn').click();
    await page.locator('.bgy-opt-btn[data-value="Sibul"]').click();
    await expect(page.locator('#latitude')).toHaveValue('14.791800');
    await expect(page.locator('#longitude')).toHaveValue('120.456800');

    // Select Kabalutan
    await page.locator('#barangay-dropdown-btn').click();
    await page.locator('.bgy-opt-btn[data-value="Kabalutan"]').click();
    await expect(page.locator('#latitude')).toHaveValue('14.813400');
    await expect(page.locator('#longitude')).toHaveValue('120.532800');
  });

  test('4. Mobile Viewport (390x844) — Layout, Responsiveness, and Tala Pinning', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/reports/report-animal.html`);
    await page.waitForLoadState('networkidle');

    // Verify map visibility and responsive dimensions
    const mapEl = page.locator('#report-map');
    await expect(mapEl).toBeVisible();
    const mapBox = await mapEl.boundingBox();
    expect(mapBox).toBeTruthy();
    if (mapBox) {
      expect(mapBox.width).toBeGreaterThan(300);
      expect(mapBox.height).toBeGreaterThan(200);
    }

    // Verify zero horizontal overflow on mobile
    const hasHorizontalScroll = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalScroll).toBeFalsy();

    // Select Tala via mobile touch
    const bgyBtn = page.locator('#barangay-dropdown-btn');
    await bgyBtn.click();
    const talaOption = page.locator('.bgy-opt-btn[data-value="Tala"]');
    await expect(talaOption).toBeVisible();
    await talaOption.click();

    // Verify values updated properly on mobile
    await expect(page.locator('#barangay')).toHaveValue('Tala');
    await expect(page.locator('#latitude')).toHaveValue('14.754300');
    await expect(page.locator('#longitude')).toHaveValue('120.430100');

    // Test touch click inside Tala on map
    await page.evaluate(() => {
      // @ts-ignore
      window.map.fire('click', { latlng: L.latLng(14.7543, 120.4301) });
    });
    await expect(page.locator('#latitude')).toHaveValue('14.754300');
    await expect(page.locator('#longitude')).toHaveValue('120.430100');
  });

});
