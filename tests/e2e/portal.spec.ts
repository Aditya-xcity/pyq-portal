import { expect, test, type Page } from '@playwright/test';

const B = '/pyq-portal/';

function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

async function noHorizontalScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, 'horizontal overflow (px)').toBeLessThanOrEqual(1);
}

test('entry page offers all five categories and a correct GitHub link', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto(B);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Graphic Era');
  for (const t of ['pyq', 'notes', 'lab-manuals', 'syllabus', 'front-pages']) await expect(page.getByTestId(`card-${t}`)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Source on GitHub' })).toHaveAttribute('href', 'https://github.com/Aditya-xcity/pyq-portal');
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    await expect(page.getByRole('link', { name: /GitHub repository/ })).toHaveAttribute('href', 'https://github.com/Aditya-xcity/pyq-portal');
  }
  const html = await page.content();
  expect(html).not.toMatch(/dQw4w9WgXcQ|youtube/i);
  await noHorizontalScroll(page);
  expect(errors).toEqual([]);
});

test('every category page loads; notes shows an empty state', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto(B + '#/notes');
  await expect(page.getByTestId('empty-state')).toBeVisible();
  await page.goto(B + '#/lab-manuals');
  await expect(page.getByTestId('external-item')).toHaveCount(18);
  await page.goto(B + '#/syllabus');
  await expect(page.getByTestId('external-item')).toHaveCount(8);
  await expect(page.getByText('Not available yet')).toHaveCount(3);
  await page.goto(B + '#/front-pages');
  await expect(page.getByRole('link', { name: /Open Introduction/ })).toHaveAttribute('href', /drive\.google\.com\/drive\/folders\/1pVTpTB8PLrDP3BXFfdnHnxM2oOzNWXt1/);
  expect(errors).toEqual([]);
});

test('GEHU and GEU stay separate; filters combine; search works', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto(B + '#/pyq?u=gehu');
  const count = async () => Number((await page.getByTestId('result-count').innerText()).split(' ')[0]);
  const gehu = await count();
  await page.getByRole('button', { name: /^GEU [(]/ }).click();
  const geu = await count();
  expect(geu).toBeGreaterThan(0);
  expect(geu).not.toBe(gehu);
  await expect(page).toHaveURL(/u=geu/);
  // GEU papers never show a GEHU-only course such as TCS-409
  await page.getByLabel('Search question papers').fill('TCS-409');
  await expect(page.getByTestId('empty-state')).toBeVisible();
  await page.getByLabel('Search question papers').fill('machine learning');
  await expect.poll(count).toBeGreaterThan(0);
  const ml = await count();
  await page.getByRole('button', { name: 'Sem 5', exact: true }).click();
  await page.getByLabel('Exam type').selectOption('mid');
  await expect.poll(count).toBeLessThanOrEqual(ml);
  for (const t of await page.getByTestId('doc-item').allInnerTexts()) expect(t.toLowerCase()).toContain('mid-term');
  expect(errors).toEqual([]);
});

test('semester selectors all work (GEHU)', async ({ page }) => {
  await page.goto(B + '#/pyq?u=gehu');
  await expect(page.getByTestId('result-count')).toBeVisible();
  const sems = await page.getByRole('group', { name: 'Semester' }).getByRole('button').allInnerTexts();
  expect(sems.length).toBeGreaterThanOrEqual(9);
  for (const s of sems.filter((s) => /^Sem \d/.test(s))) {
    await page.getByRole('button', { name: s, exact: true }).click();
    await expect(page.getByTestId('result-count')).not.toHaveText(/^0 /);
    await expect(page).toHaveURL(new RegExp(`sem=${s.slice(4)}`));
  }
});

test('document opens, PDF is served, bookmark and theme persist across reload', async ({ page, request }) => {
  const errors = watchConsole(page);
  await page.goto(B + '#/pyq?u=gehu&sem=5&type=mid');
  await page.getByTestId('doc-link').first().click();
  await expect(page).toHaveURL(/#\/pyq\/doc\/pyq-/);
  const href = await page.getByRole('link', { name: 'Download' }).getAttribute('href');
  const res = await request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('pdf');
  await expect(page.locator('iframe')).toBeVisible();
  await page.getByRole('button', { name: 'Bookmark', exact: true }).click();
  await page.evaluate(() => localStorage.setItem('pyq.theme', '"dark"'));
  await page.reload();
  await page.reload(); // direct URL + refresh
  await expect(page.getByRole('button', { name: 'Bookmarked' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto(B + '#/library');
  await expect(page.getByTestId('doc-item')).not.toHaveCount(0);
  expect(errors.filter((e) => !/pdf|Failed to load resource/i.test(e))).toEqual([]);
});

test('remembers university and semester', async ({ page }) => {
  await page.goto(B + '#/pyq');
  await page.getByRole('button', { name: /^GEU [(]/ }).click();
  await page.getByRole('button', { name: 'Sem 3', exact: true }).click();
  await page.goto(B + '#/');
  await page.goto(B + '#/pyq');
  await expect(page.getByRole('button', { name: /^GEU [(]/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Sem 3', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('mobile navigation menu works and nothing overflows', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile only');
  await page.goto(B);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('navigation', { name: 'Mobile' }).getByRole('link', { name: 'Syllabus' }).click();
  await expect(page).toHaveURL(/#\/syllabus/);
  for (const h of ['#/pyq?u=gehu', '#/pyq?u=geu', '#/lab-manuals', '#/']) {
    await page.goto(B + h);
    await noHorizontalScroll(page);
  }
});

test('legacy URLs redirect to the new pages', async ({ page }) => {
  await page.goto(B + 'website/index.html');
  await expect(page).toHaveURL(/#\/pyq$/);
  await page.goto(B + 'website/labManuals/SEM3/SEM3.html');
  await expect(page).toHaveURL(/#\/lab-manuals$/);
});

test('unknown document shows a helpful state', async ({ page }) => {
  await page.goto(B + '#/pyq/doc/nope');
  await expect(page.getByText('Paper not found')).toBeVisible();
});
