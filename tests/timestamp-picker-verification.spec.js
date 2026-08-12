const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://localhost:3000';

test.describe('Timestamp Picker UI Verification', () => {
  test('Inspect Report Animal Timestamp Picker on Desktop & Mobile', async ({ page }) => {
    // Desktop Viewport
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(`${BASE_URL}/reports/report-animal.html`);

    const lastSeenInput = page.locator('#last_seen');
    await expect(lastSeenInput).toBeAttached();

    // Mobile Viewport (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(lastSeenInput).toBeAttached();
  });
});
