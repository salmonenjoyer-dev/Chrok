import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

process.env.VITE_API_URL = 'http://backend.test';
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
after(() => server.close());
const { createRouteService, replayMinutesFor } = await server.ssrLoadModule('/src/lib/routeService.ts');
const { planLiveRoute } = await server.ssrLoadModule('/src/services/apiClient.ts');
const { SIM_REPLAY } = await server.ssrLoadModule('/src/lib/floodSim.ts');

/* A reported street on the shortest route: it must not count for a replay route. */
const street = { street: 'St. 1', depth: 'knee', parts: [[[11.57, 104.9], [11.57, 104.91]]] };
const service = createRouteService({ home: [11.57, 104.9], resolve: () => ({ p: [11.57, 104.91] }), getStreets: () => [street] });
const route = (tooDeep, more = {}) => ({
  ...service.buildRoute({ kind: 'p', i: 0 }),
  availableKinds: ['dry', 'fast', 'alt'],
  alt: [[11.57, 104.9], [11.575, 104.905], [11.57, 104.91]],
  dk: 2, fk: 1, ak: 3, etaD: 6, etaF: 3, etaA: 9,
  replayMinutes: 120,
  tooDeep,
  ...more,
});

test('a replay route picks the fewest too deep metres, and the shortest when they are equal', () => {
  const plov = route({ dry: 200, fast: 300, alt: 20 });
  assert.equal(service.bestKind(plov, plov.availableKinds), 'alt');
  /* The third route gets a card even though it is slow and long. */
  const cards = service.cardKinds(plov, 0, 'dry');
  assert.ok(cards.includes('alt'));
  assert.equal(service.roles(plov, cards).get('alt'), 'plovChrok');
  assert.equal(service.reportFor(plov, 'dry'), null);

  /* A short stretch less can be what makes the way possible. */
  const close = route({ dry: 0, fast: 40, alt: 40 });
  assert.equal(service.bestKind(close, close.availableKinds), 'dry');

  const same = route({ dry: 300, fast: 300, alt: 300 });
  assert.equal(service.bestKind(same, same.availableKinds), 'fast');
  assert.ok(![...service.roles(same, same.availableKinds).values()].includes('plovChrok'));
});

test('the replay time is kept inside directions and dropped for a live trip', () => {
  const on = { view: 'place', searchReturn: 'explore', R: null, lay: { sim: true } };
  const pick = { storm: SIM_REPLAY, step: 2 };
  assert.equal(replayMinutesFor(on, pick), 120);
  assert.equal(replayMinutesFor({ ...on, lay: { sim: false } }, pick), undefined);
  assert.equal(replayMinutesFor(on, { storm: 1, step: 2 }), undefined);
  /* A new destination in directions follows the route, not the switch. */
  assert.equal(replayMinutesFor({ ...on, view: 'dir', R: route({}), lay: { sim: false } }, pick), 120);
  assert.equal(replayMinutesFor({ ...on, view: 'search', searchReturn: 'dir', R: route({}) }, pick), 120);
  assert.equal(replayMinutesFor({ ...on, view: 'dir', R: route({}, { replayMinutes: undefined }) }, pick), undefined);
  assert.equal(service.buildRoute({ kind: 'p', i: 0 }).replayMinutes, undefined);
});

test('an older server that ignores replay_minutes is a failed load, never a route', async () => {
  const option = { kind: 'dry', eta_min: 5, distance_km: 2, coordinates: [[104.9, 11.57], [104.91, 11.57]] };
  let answer = [option];
  const sent = [];
  globalThis.fetch = async (_url, init) => {
    sent.push(JSON.parse(init.body));
    return { ok: true, json: async () => answer };
  };
  const trip = { origin_lat: 11.57, origin_lng: 104.9, dest_lat: 11.57, dest_lng: 104.91, vehicle: 'moto' };
  assert.equal(await planLiveRoute({ ...trip, replay_minutes: 120 }), null);
  /* A live trip reads the same answer, and sends what it always sent. */
  assert.deepEqual(await planLiveRoute(trip), [option]);
  assert.deepEqual(sent[1], { ...trip, step: 0 });
  answer = [{ ...option, too_deep_m: 0, unknown_m: 0 }];
  assert.deepEqual(await planLiveRoute({ ...trip, replay_minutes: 120 }), answer);
  assert.equal(sent[2].replay_minutes, 120);
});
