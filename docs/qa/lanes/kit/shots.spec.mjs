// Fixed screenshot matrix. Each state is a function(page) that drives the app from a fresh load.
// Writes OUT/<size>-<theme>-<lang>-<state>.png. Tiles take time: every shot waits for the map to settle.
import { test } from '@playwright/test';
const OUT = process.env.OUT;
const SIZES = { phone: [390, 844], small: [360, 740], ipadL: [1180, 820], ipadP: [820, 1180], laptop: [1440, 830] };
const COMBOS = [
  ...Object.keys(SIZES).map((s) => [s, 'light', 'en']),
  ['phone', 'dark', 'en'], ['small', 'dark', 'en'], ['laptop', 'dark', 'en'], ['phone', 'light', 'km'], ['laptop', 'light', 'km'],
];
const settle = async (page, ms = 1500) => page.waitForTimeout(ms);
const STATES = {
  explore: async (page) => {},
  exploreOpen: async (page) => { // phone: dock dragged/tapped open; desktop: same as explore
    const h = page.locator('#handle'); if (await h.isVisible()) { await h.click(); await settle(page); }
  },
  directions: async (page) => { await page.locator('.whereto-picks .row, [data-pick]').first().click({ force: true }).catch(async () => {
      await page.locator('#handle').click(); await settle(page, 600); await page.locator('.whereto-picks .row').first().click(); }); await settle(page, 2500); },
  nav: async (page) => { await STATES.directions(page); await page.locator('#go').click(); await settle(page, 3000); },
  place: async (page) => { await page.locator('.chk-marker:visible .map-pin').first().click({ force: true }); await settle(page, 2000); },
  tour: async (page) => { await page.evaluate(() => { sessionStorage.setItem('keepTour','1'); localStorage.removeItem('chrok.tour.v1'); }); await page.reload(); await page.locator('.chk-marker:visible').first().waitFor({ timeout: 30000 }); await settle(page, 4000); },
  tour3: async (page) => { await STATES.tour(page); for (let i = 0; i < 2; i++) { await page.locator('.tour-next').click(); await settle(page, 600); } },
  login: async (page) => { await page.goto('./#login'); await settle(page, 2500); },
};
const want = (process.env.STATES || 'explore,exploreOpen,directions,nav,place,tour,tour3,login').split(',');
for (const [size, theme, lang] of COMBOS.filter(([s, t, l]) => new RegExp(process.env.ONLY || ".").test(`${s}-${t}-${l}`))) {
  test(`${size}-${theme}-${lang}`, async ({ page }) => {
    const [w, h] = SIZES[size];
    await page.setViewportSize({ width: w, height: h });
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript(([t, l]) => { localStorage.setItem('chrok-theme', t); localStorage.setItem('chrok-lang', l);
      if (!sessionStorage.getItem('keepTour')) localStorage.setItem('chrok.tour.v1', '1'); }, [theme, lang]);
    for (const state of want) {
      await page.goto('./'); await page.evaluate(() => { sessionStorage.removeItem('keepTour'); localStorage.setItem('chrok.tour.v1','1'); }); await page.locator('.chk-marker:visible').first().waitFor({ timeout: 30000 });
      await page.waitForFunction(() => document.querySelector('.maplibregl-canvas'), null, { timeout: 30000 });
      await settle(page, 6000);
      try { await STATES[state](page); await page.screenshot({ path: `${OUT}/${size}-${theme}-${lang}-${state}.png` }); }
      catch (e) { console.log(`FAILED ${size}-${theme}-${lang}-${state}: ${String(e).slice(0, 200)}`); }
    }
  });
}
