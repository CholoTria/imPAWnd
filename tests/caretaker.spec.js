const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');

const artifactDir = path.join('C:', 'Users', 'Admin', '.gemini', 'antigravity-ide', 'brain', '1eec835f-f2d0-49e8-a9de-67033674dd46');

test.describe('Caretaker Portal UI & Workflow Verification', () => {

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('access_token', 'test_caretaker_token');
      localStorage.setItem('user', JSON.stringify({ given_name: 'Pound', last_name: 'Caretaker', role: 'caretaker' }));
    });
  });

  test('1. Caretaker Dashboard - Desktop (1920x1080)', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('http://localhost:3000/dashboard/caretaker-dashboard.html', { waitUntil: 'networkidle' });
    
    // Open Add Animal Profile modal
    const addBtn = page.locator('button:has-text("Add Animal Profile")');
    if (await addBtn.isVisible()) {
      await addBtn.click();
    }

    await page.screenshot({ path: path.join(artifactDir, 'caretaker_dashboard_desktop.png'), fullPage: true });

    // Verify Default status is Redeemable
    const statusSelect = page.locator('#add-status');
    if (await statusSelect.isVisible()) {
      const selectedVal = await statusSelect.inputValue();
      expect(selectedVal).toBe('Redeemable');
    }

    // Verify Label is Dog/Cat Number
    const labelText = await page.locator('label:has-text("Dog/Cat Number")').textContent();
    expect(labelText).toContain('Dog/Cat Number');
  });

  test('2. Caretaker Dashboard - Mobile (390x844)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:3000/dashboard/caretaker-dashboard.html', { waitUntil: 'networkidle' });
    
    const addBtn = page.locator('button:has-text("Add Animal Profile")');
    if (await addBtn.isVisible()) {
      await addBtn.click();
    }

    await page.screenshot({ path: path.join(artifactDir, 'caretaker_dashboard_mobile.png'), fullPage: true });
  });

  test('3. Cancel Impounding API & Response Contract', async ({ request }) => {
    // Fetch animals list from server
    const getRes = await request.get('http://localhost:3000/api/profiling/animals');
    expect(getRes.ok()).toBeTruthy();
    const getData = await getRes.json();
    expect(getData.success).toBeTruthy();
    
    if (getData.animals && getData.animals.length > 0) {
      const targetAnimalId = getData.animals[0].id;
      
      const payload = Buffer.from(JSON.stringify({ sub: '25fec768-90d1-4ab1-b5d4-9aa16f995f2a' })).toString('base64');
      const testToken = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${payload}.dummy_signature`;

      // Call cancel impounding PATCH request
      const cancelRes = await request.patch(`http://localhost:3000/api/profiling/animals/${targetAnimalId}`, {
        headers: { 'Authorization': `Bearer ${testToken}` },
        data: { cancel_impound: true }
      });

      expect(cancelRes.ok()).toBeTruthy();
      const cancelData = await cancelRes.json();
      
      // Verify response contains success: true and success message
      expect(cancelData.success).toBe(true);
      expect(cancelData.message).toContain('Impounding cancelled successfully.');
    }
  });

});
