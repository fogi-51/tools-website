const { test, expect } = require('@playwright/test');

test('homepage renders, filters and searches tool cards', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#toolGrid .card[data-category]')).toHaveCount(27);
  await page.locator('[data-filter="image"]').click();
  await expect(page.locator('#toolGrid .card:visible')).toHaveCount(8);
  await page.locator('#toolSearch').fill('word counter');
  await expect(page.locator('#toolGrid .card:visible')).toHaveCount(0);
  await page.locator('[data-filter="all"]').click();
  await page.locator('#toolSearch').fill('word counter');
  await expect(page.locator('#toolGrid .card:visible')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('every advertised tool page loads without a placeholder or runtime exception', async ({ page, request }) => {
  await page.goto('/');
  const paths = await page.locator('#toolGrid a.card').evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('href')).filter(Boolean)
  );
  expect(paths).toHaveLength(27);

  const failures = [];
  for (const path of paths) {
    const pageErrors = [];
    const tab = await page.context().newPage();
    tab.on('pageerror', error => pageErrors.push(error.message));
    const response = await tab.goto('/' + path, { waitUntil: 'domcontentloaded' });
    const bodyText = (await tab.locator('body').innerText().catch(() => '')).trim();
    const controls = await tab.locator('input, textarea, select, button').count();
    if (!response || !response.ok()) failures.push(path + ': HTTP ' + (response?.status() ?? 'no response'));
    const pageTitle = await tab.title();
    if (!pageTitle.trim()) failures.push(path + ': document title is missing');
    if (/^coming soon$/i.test(bodyText)) failures.push(path + ': placeholder page');
    if (controls === 0) failures.push(path + ': no interactive controls found');
    if (pageErrors.length) failures.push(path + ': ' + pageErrors.join(' | '));
    await tab.close();
  }
  expect(failures, failures.join('\n')).toEqual([]);
});
