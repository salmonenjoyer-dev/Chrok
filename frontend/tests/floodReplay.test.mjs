import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

/* Vite reads the TypeScript, so the tests need no other package. */
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
after(() => server.close());
const { parseReplay, replayDepthAt, replayGeoJSON } = await server.ssrLoadModule('/src/lib/floodReplay.ts');
const { REPLAY_MINUTES } = await server.ssrLoadModule('/src/lib/floodSim.ts');
const { waterlineSentence } = await server.ssrLoadModule('/src/pages/MapPage/waterline.ts');
const { copyFor } = await server.ssrLoadModule('/src/i18n/index.ts');

const minutes = [...REPLAY_MINUTES];
const depths = [3, 10, 20, 30, 40, 50, 40, 30, 20, 10, 0];
/* A wet street and a dry one, about 220 m north of it. Both run east. */
const tiny = { minutes, streets: [[[10490000, 1157000, 100, 0], depths], [[10490000, 1157200, 100, 0], 0]] };

test('the app and the replay file agree', () => {
  const file = JSON.parse(readFileSync(new URL('../public/map-data/flood-replay-2023-07-03.json', import.meta.url), 'utf8'));
  assert.deepEqual(file.minutes, minutes);
  const wet = replayGeoJSON(parseReplay(file)).features;
  assert.ok(wet.length > 0);
  assert.equal(Object.keys(wet[0].properties).length, minutes.length);
});

test('a bad file is refused', () => {
  const line = [10490000, 1157000, 100, 0];
  for (const bad of [null, {}, { minutes, streets: [] }, { minutes: minutes.slice(1), streets: tiny.streets },
    { minutes, streets: [[line, [1, 2]]] }, { minutes, streets: [[[1, 2], 0]] }, { minutes, streets: [[line, null]] }]) {
    assert.throws(() => parseReplay(bad));
  }
});

test('the nearest street gives the depth: dry is 0, too far is null', () => {
  const replay = parseReplay(tiny);
  assert.equal(replayDepthAt(replay, [11.5701, 104.9005], 2), 20);
  assert.equal(replayDepthAt(replay, [11.572, 104.9005], 2), 0);
  /* 110 m from both, then 110 m past the end of the wet one. */
  assert.equal(replayDepthAt(replay, [11.571, 104.9005], 2), null);
  assert.equal(replayDepthAt(replay, [11.57, 104.902], 2), null);
  assert.equal(replayGeoJSON(replay).features.length, 1);
});

test('the water is placed against the vehicle', () => {
  const en = copyFor('en');
  assert.equal(waterlineSentence(en, 0, 0), 'No water here');
  assert.equal(waterlineSentence(en, 17, 0), 'Under your wheel hub');
  assert.equal(waterlineSentence(en, 32, 0), 'Over your wheel hub, just under the exhaust');
});
