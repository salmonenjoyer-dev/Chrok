import { test as base, expect } from '@playwright/test';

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

/** Sign in through the demo login with any valid email and non-empty password. */
async function login(page) {
  await page.goto('./#login');
  await page.locator('#loginEmail').fill('demo@example.com');
  await page.locator('#loginPassword').fill('demo-password');
  await page.locator('#loginForm button[type="submit"]').click();
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
}

test('first visit opens the map without signing in', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
  await expect(page.locator('#loginForm')).toHaveCount(0);
});

test('guest can sign in from the profile menu and returns to the map', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('chrok.tour.v1', '1'));
  await page.goto('./');
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
  await page.locator('#profileBtn').click();
  await page.getByRole('menuitem', { name: 'Sign in' }).click();
  await expect(page.locator('#loginForm')).toBeVisible();
  await page.locator('#loginEmail').fill('demo@example.com');
  await page.locator('#loginPassword').fill('x');
  await page.locator('#loginForm button[type="submit"]').click();
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
  await page.locator('#profileBtn').click();
  await expect(page.locator('#profileLogout')).toBeVisible();
  await expect(page.locator('#profileLogout')).toHaveText('Log out');
});

test('first load has no errors, registers the service worker, and renders the map', async ({ page }) => {
  await login(page);

  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 15000,
      message: 'page should be controlled by the service worker after reload',
    })
    .toBe(true);

  /* Markers are DOM markers added after MapLibre style.load, so this also
     proves the map finished booting. The session survives the reload. */
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
});

test('the CSP allows the app, fonts, map, and worker with no violations', async ({ page }) => {
  /* Collect violations from the first parsed document on: a blocked inline
     script, stylesheet, font, worker, glyph, sprite or tile lands here. */
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__cspViolations.push(
        `${event.violatedDirective} blocked ${event.blockedURI || 'inline'}`,
      );
    });
  });

  await login(page);

  const violations = await page.evaluate(() => window.__cspViolations);
  expect(violations, 'CSP violations').toEqual([]);
});

test('theme toggle works', async ({ page }) => {
  await login(page);

  const before = await effectiveTheme(page);
  const expected = before === 'light' ? 'dark' : 'light';
  /* The theme switch lives in the profile menu. Skip the first-visit guide first. */
  await page.locator('.tour-skip').click();
  await page.locator('#profileBtn').click();
  await page.locator('#menuTheme').click();

  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
    .toBe(expected);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('chrok-theme')))
    .toBe(expected);
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
});

test('first-visit guide shows once and can be replayed', async ({ page }) => {
  await login(page);

  await expect(page.locator('.tour-card')).toBeVisible();
  await page.locator('.tour-skip').click();
  await expect(page.locator('.tour-card')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('.chk-marker').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
  await page.waitForTimeout(1500);
  await expect(page.locator('.tour-card')).toHaveCount(0);

  await page.locator('#profileBtn').click();
  await page.getByRole('menuitem', { name: 'Show guide' }).click();
  await expect(page.locator('.tour-card')).toBeVisible();
});

test('offline reload still boots the app', async ({ page }) => {
  await login(page);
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

test('a non-chrok cache survives service worker activation', async ({ page, baseURL }) => {
  /* Create the foreign cache on the origin before this app registers (or
     activates) its worker, then prove activation did not delete it. */
  const origin = new URL(baseURL).origin;
  await page.goto(`${origin}/pwa/manifest.webmanifest`);
  await page.evaluate(async () => {
    const cache = await caches.open('other-app-cache');
    await cache.put('/other-app', new Response('keep me'));
  });

  await login(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 15000,
      message: 'page should be controlled by the service worker',
    })
    .toBe(true);

  const cachesAfterActivation = await page.evaluate(async () => {
    const keys = await caches.keys();
    const foreign = await caches.match('/other-app');
    return { keys, foreignText: foreign ? await foreign.text() : null };
  });
  expect(cachesAfterActivation.keys).toContain('other-app-cache');
  expect(cachesAfterActivation.keys.some((key) => key.startsWith('chrok-shell-'))).toBe(true);
  expect(cachesAfterActivation.foreignText).toBe('keep me');
});

test('explore starts without a route and shows the Where-to card', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('chrok.tour.v1', '1'));
  await login(page);

  await expect(page.locator('.whereto-card')).toBeVisible();
  await expect(page.locator('.whereto-btn')).toBeVisible();
  await expect(page.locator('.rc-spare')).toHaveCount(0);
  await expect(page.locator('#pane .route')).toHaveCount(0);
});

test('first quick pick opens directions with a route card', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('chrok.tour.v1', '1'));
  await login(page);

  await page.locator('.whereto-picks .row').first().click();
  await expect(page.locator('#pane .route')).toHaveCount(2);
  await expect(page.locator('#go')).toBeVisible();
  await expect(page.locator('.whereto-card')).toHaveCount(0);
});
