const { test, expect } = require('@playwright/test');

test('homepage renders, filters and searches tool cards', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#toolGrid .card[data-category]')).toHaveCount(30);
  await page.locator('[data-filter="image"]').click();
  await expect(page.locator('#toolGrid .card:visible')).toHaveCount(9);
  await page.locator('[data-filter="all"]').click();
  await page.locator('#toolSearch').fill('word counter');
  await expect(page.locator('#toolGrid .card:visible')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('every advertised tool page loads without a placeholder or runtime exception', async ({ page }) => {
  await page.goto('/');
  const paths = await page.locator('#toolGrid a.card').evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('href')).filter(Boolean)
  );
  expect(paths).toHaveLength(30);
  const failures = [];
  for (const path of paths) {
    const pageErrors = [];
    const tab = await page.context().newPage();
    tab.on('pageerror', error => pageErrors.push(error.message));
    const response = await tab.goto('/' + path, { waitUntil: 'domcontentloaded' });
    const bodyText = (await tab.locator('body').innerText().catch(() => '')).trim();
    const controls = await tab.locator('input, textarea, select, button').count();
    if (!response || !response.ok()) failures.push(path + ': HTTP ' + (response?.status() ?? 'no response'));
    if (!(await tab.title()).trim()) failures.push(path + ': missing document title');
    if (/^coming soon$/i.test(bodyText)) failures.push(path + ': placeholder page');
    if (controls === 0) failures.push(path + ': no interactive controls');
    if (pageErrors.length) failures.push(path + ': ' + pageErrors.join(' | '));
    await tab.close();
  }
  expect(failures, failures.join('\n')).toEqual([]);
});

test('mobile viewport can use the homepage and all three rebuilt tools without horizontal overflow', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chrome', 'Mobile emulation project only');
  await page.goto('/');
  const paths = await page.locator('#toolGrid a.card').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')).filter(Boolean));
  const failures = [];
  for (const path of ['/', ...paths]) {
    await page.goto(path);
    await expect(page.locator('body')).toBeVisible();
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    if (dimensions.scroll > dimensions.width + 1) failures.push(path + ': ' + dimensions.scroll + 'px content on ' + dimensions.width + 'px viewport');
  }
  expect(failures, failures.join('\\n')).toEqual([]);
});
