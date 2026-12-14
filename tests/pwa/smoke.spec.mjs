import { test as base, expect } from '@playwright/test';

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/liberty';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';
const MARKER_TIMEOUT = 30000;

/* Every test collects uncaught page errors and console errors. The fixture
   fails the test on any page error, and prints console errors as context. */
const test = base.extend({
  errorLog: [
    async ({ page }, use) => {
      const pageErrors = [];
      const consoleErrors = [];
      page.on('pageerror', (error) => pageErrors.push(error));
      page.on('console', (message) => {
        if (message.type() === 'error') consoleErrors.push(message.text());
      });
      await use({ pageErrors, consoleErrors });
      const details = [
        ...pageErrors.map((error) => error.stack || error.message || String(error)),
        consoleErrors.length ? `console errors:\n${consoleErrors.join('\n')}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      expect(pageErrors, `page errors:\n${details}`).toEqual([]);
    },
    { auto: true },
  ],
});

const effectiveTheme = (page) =>
  page.evaluate(() => {
    const explicit = document.documentElement.dataset.theme;
    if (explicit === 'light' || explicit === 'dark') return explicit;
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

test('first load has no errors and registers the service worker', async ({ page }) => {
  await page.goto('./');

  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 15000,
      message: 'page should be controlled by the service worker after reload',
    })
    .toBe(true);

  /* Markers are DOM markers added by drawMap(), which only runs after
     style.load — so this also proves MapLibre finished booting. */
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
});

test('the CSP allows the map and its worker with no violations', async ({ page }) => {
  /* Collect violations from the first parsed document on: a blocked inline
     script, worker, glyph, sprite or tile would land here. */
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__cspViolations.push(
        `${event.violatedDirective} blocked ${event.blockedURI || 'inline'}`,
      );
    });
  });

  await page.goto('./');

  /* style.load draws the markers, so the same wait as the first-load test also
     proves the map style, worker and tile fetches passed the policy. */
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });

  const violations = await page.evaluate(() => window.__cspViolations);
  expect(violations, 'CSP violations').toEqual([]);
});

test('theme toggle swaps the map style', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });

  /* Count style.load events from here on, so the test proves the basemap
     really reloaded instead of relying on markers that survive setStyle. */
  await page.evaluate(() => {
    window.__chrokStyleLoads = 0;
    window._chrokMap.on('style.load', () => {
      window.__chrokStyleLoads += 1;
    });
  });

  const before = await effectiveTheme(page);
  await page.locator('#themeBtn').click();

  const expected = before === 'light' ? 'dark' : 'light';
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
    .toBe(expected);
  await expect
    .poll(() => page.evaluate(() => window.__chrokStyleLoads), { timeout: MARKER_TIMEOUT })
    .toBeGreaterThan(0);
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
});

test.describe('unreachable style', () => {
  test.use({ serviceWorkers: 'block' });

  test('theme toggle reverts when the other style is unreachable', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });

    const before = await effectiveTheme(page);
    const blockedStyle = before === 'light' ? STYLE_DARK : STYLE_LIGHT;
    await page.route(blockedStyle, (route) => route.abort());

    await page.locator('#themeBtn').click();

    await expect(page.locator('#toast')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('#toast')).toContainText('Map style unavailable');
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe(before);
  });
});

test('offline reload still boots the app', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 15000,
      message: 'page should be controlled by the service worker before going offline',
    })
    .toBe(true);

  /* Reload once so the shell is served by the service worker, not just the
     network response from the first load. */
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });

  await page.context().setOffline(true);
  await page.reload();

  await expect(page.locator('#chips button').first()).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#pane')).not.toBeEmpty();
});
