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
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
}

test('first visit opens the map without signing in', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
  await expect(page.locator('#loginForm')).toHaveCount(0);
});

test.describe('map chunk failure', () => {
  test.use({ serviceWorkers: 'block' });

  test('shows the error screen and Try again reloads the app', async ({ page }) => {
    await page.route(/MapPage-.*\.js/, (route) => route.abort('failed'), { times: 1 });

    await page.goto('./');
    await expect(page.getByRole('heading', { name: "Couldn't load the map." })).toBeVisible();
    await expect(page.getByText('Check your connection and try again.')).toBeVisible();
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
  });
});

test('browser Back closes overlays instead of leaving the app', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('chrok.tour.v1', '1'));
  await page.goto('./');
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });

  /* A place sheet: browser Back returns to explore and keeps the app loaded. */
  await page.locator('.chk-marker:visible .map-pin').first().click({ force: true });
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'place');
  await page.goBack();
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'explore');
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible();

  /* Directions opened from a place suggestion: browser Back returns to explore. */
  await page.locator('.whereto-picks .row').nth(1).click();
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'dir');
  await page.goBack();
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'explore');

  /* Layers panel: browser Back closes it. */
  await page.locator('#layBtn').click();
  await expect(page.locator('#layers')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#layers')).toBeHidden();
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'explore');

  /* In-app back consumes its history entry and still works. */
  await page.locator('.chk-marker:visible .map-pin').first().click({ force: true });
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'place');
  await page.locator('#sBack').click();
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'explore');
  await expect.poll(() => page.evaluate(() => history.state?.chk ?? null)).toBeNull();

  /* The Escape path also returns to explore and consumes its entry. */
  await page.locator('.whereto-picks .row').nth(1).click();
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'dir');
  await page.keyboard.press('Escape');
  await expect(page.locator('#app')).toHaveAttribute('data-view', 'explore');
  await expect.poll(() => page.evaluate(() => history.state?.chk ?? null)).toBeNull();
});

test('document title returns to Chrok when Back opens the map again', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('chrok.tour.v1', '1'));
  await page.goto('./');
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
  await expect(page).toHaveTitle('Chrok');

  await page.goto('./#login');
  await expect(page.locator('#loginForm')).toBeVisible();
  await expect(page).not.toHaveTitle('Chrok');

  await page.goBack();
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
  await expect(page).toHaveTitle('Chrok');
});

test('guest can sign in from the profile menu and returns to the map', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('chrok.tour.v1', '1'));
  await page.goto('./');
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
  await page.locator('#profileBtn').click();
  await page.getByRole('menuitem', { name: 'Sign in' }).click();
  await expect(page.locator('#loginForm')).toBeVisible();
  await page.locator('#loginEmail').fill('demo@example.com');
  await page.locator('#loginPassword').fill('x');
  await page.locator('#loginForm button[type="submit"]').click();
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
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
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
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
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
});

test('first-visit guide shows once and can be replayed', async ({ page }) => {
  await login(page);

  await expect(page.locator('.tour-card')).toBeVisible();
  await page.locator('.tour-skip').click();
  await expect(page.locator('.tour-card')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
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
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });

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

test('map credit is a collapsed © button that toggles', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem('chrok.tour.v1', '1'));
  await login(page);

  const toggle = page.locator('#attrToggle');
  await expect(toggle).toHaveText('©');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#attrPanel a')).toHaveCount(2);
  await expect(page.locator('#attrPanel a').first()).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#attrPanel a').first()).toBeVisible();
  await expect(page.locator('#attrPanel a').last()).toBeVisible();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#attrPanel a').first()).toBeHidden();
});

test('phone: control stack never overlaps the bottom dock', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('chrok.tour.v1', '1'));
  for (const [width, height] of [[360, 640], [412, 780]]) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
    const boxes = await page.evaluate(() => {
      const rect = (selector) => {
        const box = document.querySelector(selector)?.getBoundingClientRect();
        return box ? { left: box.left, right: box.right, top: box.top, bottom: box.bottom } : null;
      };
      return { stack: rect('#ctrlStack'), sheet: rect('#sheet'), chips: rect('#chips') };
    });
    expect(boxes.stack, 'control stack is rendered').not.toBeNull();
    expect(boxes.sheet, 'bottom dock is rendered').not.toBeNull();
    expect(boxes.chips, 'vehicle chips are rendered').not.toBeNull();
    const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    expect(intersects(boxes.stack, boxes.sheet), `stack intersects sheet at ${width}x${height}`).toBe(false);
    expect(intersects(boxes.stack, boxes.chips), `stack intersects chips at ${width}x${height}`).toBe(false);
  }
});

test('phone: directions sheet drags open to show all its content, and back down', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('chrok.tour.v1', '1'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await expect(page.locator('.chk-marker:visible').first()).toBeVisible({ timeout: MARKER_TIMEOUT });
  await page.locator('.whereto-picks .row').first().click();
  await expect(page.locator('#pane .route')).toHaveCount(2);
  await expect(page.locator('#go')).toBeVisible();

  const handle = await page.locator('#handle').boundingBox();
  expect(handle, 'sheet handle is visible').not.toBeNull();
  const center = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 };
  const sheetHeight = async () => (await page.locator('#sheet').boundingBox()).height;
  const peek = await sheetHeight();

  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x, center.y - 400, { steps: 12 });
  await page.mouse.up();
  await expect.poll(sheetHeight).toBeGreaterThan(peek);
  /* Fully open, the Start button and the demo note are inside the sheet. */
  const sheetBottom = async () => { const box = await page.locator('#sheet').boundingBox(); return box.y + box.height; };
  const goBox = await page.locator('#go').boundingBox();
  expect(goBox.y + goBox.height).toBeLessThanOrEqual(await sheetBottom());
  const grown = await sheetHeight();

  const handleAgain = await page.locator('#handle').boundingBox();
  const centerAgain = { x: handleAgain.x + handleAgain.width / 2, y: handleAgain.y + handleAgain.height / 2 };
  await page.mouse.move(centerAgain.x, centerAgain.y);
  await page.mouse.down();
  await page.mouse.move(centerAgain.x, centerAgain.y + 400, { steps: 12 });
  await page.mouse.up();
  await expect.poll(sheetHeight).toBeLessThan(grown);
});

test('login skip link stays on the auth screen and focuses main', async ({ page }) => {
  await page.goto('./#login');
  await expect(page.locator('#loginForm')).toBeVisible();
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#loginForm')).toBeVisible();
  const state = await page.evaluate(() => {
    const active = document.activeElement;
    return {
      hash: location.hash,
      activeId: active?.id ?? '',
      insideMain: Boolean(active && document.getElementById('authMain')?.contains(active)),
    };
  });
  expect(state.hash).toBe('#login');
  expect(state.activeId === 'authMain' || state.insideMain).toBe(true);
});

test('login control padding and icon focus the input', async ({ page }) => {
  await page.goto('./#login');
  const control = page.locator('.auth-control').first();
  const box = await control.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box.x + box.width - 12, box.y + 6);
  await expect(page.locator('#loginEmail')).toBeFocused();
  await page.locator('#loginPassword').blur();
  await page.locator('.auth-control svg').first().click();
  await expect(page.locator('#loginEmail')).toBeFocused();
});

test('auth screens: verify status, register targets, terms and toast copy', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('./#verify-email');
  await expect(page.locator('#verifyEmailTitle')).toBeVisible();
  for (let i = 0; i < 6; i++) await page.locator('.otp input').nth(i).fill(String(i + 1));
  await page.locator('[data-screen="verify-email"] button[type="submit"]').click();
  const verifyStatus = page.locator('[data-screen="verify-email"] .status-banner');
  await expect(verifyStatus).toBeVisible();
  await page.locator('.otp input').nth(5).fill('');
  await page.locator('[data-screen="verify-email"] button[type="submit"]').click();
  await expect(verifyStatus).toBeHidden();
  await expect(page.locator('[data-screen="verify-email"] .otp-message')).not.toBeEmpty();
  await page.locator('[data-screen="verify-email"] .switch-copy a').click();
  await expect(page).toHaveURL(/#register$/);
  await expect(page.locator('#registerForm')).toBeVisible();

  const boxes = await page.evaluate(() => {
    const rect = (el) => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, height: b.height }; };
    return {
      terms: rect(document.querySelector('#terms')),
      links: [...document.querySelectorAll('.inline-link')].map(rect),
    };
  });
  expect(boxes.terms.height).toBeGreaterThanOrEqual(44);
  boxes.links.forEach((link) => expect(link.height).toBeGreaterThanOrEqual(44));
  const all = [boxes.terms, ...boxes.links];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      const overlaps = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      expect(overlaps, `auth target ${i} overlaps ${j}`).toBe(false);
    }
  }

  await page.locator('[data-screen="register"] button[type="submit"]').click();
  await expect(page.locator('#termsMsg')).not.toBeEmpty();
  await page.locator('label.check').click();
  await expect(page.locator('#termsMsg')).toBeEmpty();

  await page.locator('.inline-link').last().click();
  await expect(page.locator('.toast')).toHaveText('The Privacy Policy page is not connected in this prototype.');
});
