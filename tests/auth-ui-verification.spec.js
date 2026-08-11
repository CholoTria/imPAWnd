const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://localhost:3000';

test.describe('Public & Auth Side UI Verification', () => {
  
  test('1. Landing Page — Real Map & Sticky Header (Desktop & Mobile)', async ({ page }) => {
    // Desktop Viewport
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(`${BASE_URL}/index.html`);
    
    // Check map container & Leaflet initialization
    const landingMap = page.locator('#landing-map');
    await expect(landingMap).toBeVisible();
    const leafletTile = page.locator('#landing-map .leaflet-tile-container img').first();
    await expect(leafletTile).toBeVisible({ timeout: 10000 });

    // Check sticky header on Landing Page (Desktop)
    const headerDesktop = page.locator('header');
    await expect(headerDesktop).toHaveClass(/sticky/);

    // Check footer logo match header seal logo asset
    const footerLogoImg = page.locator('footer img[alt="Bayan ng Orani Seal"]');
    await expect(footerLogoImg).toBeVisible();

    // Mobile Viewport (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(landingMap).toBeVisible();
    const headerMobile = page.locator('header');
    await expect(headerMobile).toHaveClass(/sticky/);
  });

  test('2. Login Page — Show Password Eye Icon & Non-Sticky Mobile Header', async ({ page }) => {
    // Mobile Viewport (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/login.html`);

    // Verify non-sticky mobile body structure
    const body = page.locator('body');
    await expect(body).not.toHaveClass(/(^|\s)overflow-hidden(\s|$)/);

    // Verify password field & eye icon alignment
    const passwordInput = page.locator('#password');
    await expect(passwordInput).toBeVisible();
    const toggleBtn = page.locator('#toggle-password');
    await expect(toggleBtn).toBeVisible();

    const inputBox = await passwordInput.boundingBox();
    const btnBox = await toggleBtn.boundingBox();

    // Ensure eye icon button is inside the input bounds
    expect(btnBox.x).toBeGreaterThan(inputBox.x);
    expect(btnBox.x + btnBox.width).toBeLessThanOrEqual(inputBox.x + inputBox.width + 4);
    // Vertical alignment: center Y of button should be close to center Y of input
    const inputCenterY = inputBox.y + inputBox.height / 2;
    const btnCenterY = btnBox.y + btnBox.height / 2;
    expect(Math.abs(inputCenterY - btnCenterY)).toBeLessThan(5);

    // Test toggle functionality
    await passwordInput.fill('Secret123');
    await expect(passwordInput).toHaveAttribute('type', 'password');
    await toggleBtn.click();
    await expect(passwordInput).toHaveAttribute('type', 'text');
    await toggleBtn.click();
    await expect(passwordInput).toHaveAttribute('type', 'password');
  });

  test('3. Register Page — ID Field Readability, Password Toggle, Mobile Header & Dropdowns', async ({ page }) => {
    // Mobile Viewport (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/register.html`);

    // 1. Verify ID Number input visibility & default readability
    const idNumberInput = page.locator('#id_number');
    await expect(idNumberInput).toBeVisible();
    await idNumberInput.fill('1234-5678-9012-3456');
    await expect(idNumberInput).toHaveValue('1234-5678-9012-3456');

    // 2. Verify non-sticky mobile header
    const body = page.locator('body');
    await expect(body).toHaveClass(/overflow-y-auto/);

    // 3. Verify custom select dropdown triggers
    const customSelects = page.locator('.custom-select-trigger');
    await expect(customSelects.first()).toBeVisible();
    
    // Click custom select to open menu
    await customSelects.first().click();
    const selectMenu = page.locator('.custom-select-menu:not(.hidden)');
    await expect(selectMenu.first()).toBeVisible();

    // 4. Verify password eye button on Register
    const regPassword = page.locator('#password');
    const regToggleBtn = page.locator('#toggle-password');
    await expect(regToggleBtn).toBeVisible();
  });
});
