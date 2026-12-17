// UX checks: thumb reach on phones, and sunlight contrast for depth readings.
// Run from tests/pwa: PORT=.. npx playwright test -c ux.config.mjs   (prints a table, fails on any miss)
import { test, expect } from '@playwright/test';

const PHONES = [[390, 844], [360, 740]];
// Primary actions must sit where a thumb reaches: element centre in the bottom 55% of the screen.
const REACH_MIN = 0.45;

async function boot(page, w, h, theme) {
  await page.setViewportSize({ width: w, height: h });
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript((t) => { localStorage.setItem('chrok-theme', t); localStorage.setItem('chrok.tour.v1', '1'); }, theme);
  await page.goto('./');
  await page.locator('.chk-marker:visible').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(2500);
}
const centreY = (page, sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return r.height ? r.top + r.height / 2 : null; });

for (const [w, h] of PHONES) {
  test(`reach ${w}x${h}`, async ({ page }) => {
    await boot(page, w, h, 'light');
    const misses = [];
    const check = async (label, sel) => {
      const y = await centreY(page, sel).catch(() => null);
      if (y == null) { misses.push(`${label}: not found (${sel})`); return; }
      const frac = y / h;
      console.log(`reach ${w}x${h} ${label.padEnd(22)} y=${Math.round(y)} (${(frac * 100).toFixed(0)}%)`);
      if (frac < REACH_MIN) misses.push(`${label} centre at ${(frac * 100).toFixed(0)}% of height`);
    };
    await check('where-to button', '.whereto-btn');
    await check('nearest shelter row', '[data-tour="shelter"]');
    await page.locator('[data-tour="shelter"], .whereto-picks .row').first().click();
    await page.waitForTimeout(2000);
    await check('route card (best)', '#pane .route');
    await check('Start', '#go');
    await page.locator('#go').click();
    await page.waitForTimeout(2500);
    await check('nav Exit', '#exitNav');
    expect(misses, misses.join('\n')).toEqual([]);
  });
}

// WCAG contrast of an element's text against its own resolved background.
const contrastJs = (el) => {
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  let bg = null;
  for (let n = el; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0.95) { bg = c; break; } }
  const fg = rgb(getComputedStyle(el).color);
  if (!bg) return null;
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
};

for (const theme of ['light', 'dark']) {
  test(`sunlight contrast ${theme}`, async ({ page }) => {
    await boot(page, 390, 844, theme);
    const misses = [];
    // Depth badges in each level: text must hit 7:1 (AAA) against the badge fill.
    for (const level of ['safe', 'watch', 'avoid']) {
      for (const step of [0, 1, 2, 3]) {
        await page.locator('.fc-seg button').nth(step).click().catch(() => {});
        await page.waitForTimeout(400);
        const els = page.locator(`.flood-lbl.${level} span`);
        if (await els.count()) {
          const ratio = await els.first().evaluate(contrastJs);
          console.log(`contrast ${theme} badge ${level.padEnd(5)} ${ratio?.toFixed(2)}`);
          if (ratio == null || ratio < 7) misses.push(`badge ${level}: ${ratio?.toFixed(2)} < 7`);
          break;
        }
      }
    }
    // Water-ahead reading in navigation.
    await page.locator('.fc-seg button').first().click().catch(() => {});
    await page.locator('[data-tour="shelter"], .whereto-picks .row').first().click();
    await page.waitForTimeout(1500);
    await page.locator('#go').click();
    await page.waitForTimeout(2500);
    for (const sel of ['.nt .dist', '.nt .st']) {
      const ratio = await page.locator(sel).first().evaluate(contrastJs).catch(() => null);
      console.log(`contrast ${theme} ${sel.padEnd(12)} ${ratio?.toFixed(2)}`);
      if (ratio == null || ratio < 7) misses.push(`${sel}: ${ratio?.toFixed(2)} < 7`);
    }
    for (const sel of ['.nav-depth-val', '.nav-depth-status']) {
      const ratio = await page.locator(sel).first().evaluate(contrastJs).catch(() => null);
      console.log(`contrast ${theme} ${sel.padEnd(12)} ${ratio?.toFixed(2)}`);
      if (ratio == null || ratio < 7) misses.push(`${sel}: ${ratio?.toFixed(2)} < 7`);
    }
    expect(misses, misses.join('\n')).toEqual([]);
  });
}
