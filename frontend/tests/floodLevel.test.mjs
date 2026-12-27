import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
after(() => server.close());
const { parseFloodLevel, parseRiskStreets } = await server.ssrLoadModule('/src/lib/floodLevel.ts');
const { copyFor } = await server.ssrLoadModule('/src/i18n/index.ts');

const now = Date.parse('2026-10-10T15:00:00+07:00');
const level = (more, at = now) => parseFloodLevel({ level: 'warning', made_at: '2026-10-10T14:50:00+07:00', ...more }, at).level;

test('a fresh level is read', () => {
  for (const want of ['low', 'watch', 'warning']) assert.equal(level({ level: want }), want);
});

test('a missing, broken, old or other-day answer is unknown, never low', () => {
  assert.equal(parseFloodLevel(null, now).level, 'unknown');
  for (const more of [{ level: 'unknown' }, { level: 'dry' }, { level: undefined }, { made_at: 'x' }, { made_at: undefined }, { level: 'low', made_at: '2026-10-10T13:00:00+07:00' }]) {
    assert.equal(level(more), 'unknown');
  }
  assert.equal(level({ level: 'low', made_at: '2026-10-09T23:55:00+07:00' }, Date.parse('2026-10-10T00:05:00+07:00')), 'unknown');
});

test('the estimated streets are lines, and a broken file fails', () => {
  const file = JSON.parse(readFileSync(new URL('../public/map-data/flood-risk.geojson', import.meta.url), 'utf8'));
  assert.ok(parseRiskStreets(file).features[0].geometry.coordinates.length > 100);
  for (const bad of [null, {}, { type: 'FeatureCollection', features: [] }, { type: 'FeatureCollection', features: [{ geometry: { type: 'Point' } }] }]) {
    assert.throws(() => parseRiskStreets(bad));
  }
});

test('every level has words in both languages, and none says a street is safe', () => {
  for (const lang of ['en', 'km']) {
    const copy = copyFor(lang);
    for (const name of ['loading', 'low', 'watch', 'warning', 'unknown']) assert.ok(copy.floodLevel[name]);
    assert.ok(copy.floodLevelNote);
  }
  assert.doesNotMatch(JSON.stringify(copyFor('en').floodLevel), /safe|dry/i);
});
