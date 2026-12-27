import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { minutesOf, REPLAY_MINUTES, SIM_BOUNDS, SIM_MINUTES, SIM_REPLAY, SIM_STORMS_MM, simUrl } from '../src/lib/floodSim.ts';

const file = (path) => new URL(`../public/${path.replace(/^\.?\//, "")}`, import.meta.url);

test('the app and the simulation files agree', () => {
  const index = JSON.parse(readFileSync(file('/map-data/flood-sim/index.json'), 'utf8'));
  assert.deepEqual(index.bounds, [...SIM_BOUNDS]);
  assert.deepEqual(index.storms_mm, [...SIM_STORMS_MM]);
  assert.deepEqual(index.minutes, [...SIM_MINUTES]);
  SIM_STORMS_MM.forEach((_, storm) => SIM_MINUTES.forEach((_m, step) => {
    assert.ok(existsSync(file(simUrl({ storm, step }))), simUrl({ storm, step }));
  }));
});

test('one time index is the same minute in the storms and the replay', () => {
  assert.equal(minutesOf(SIM_REPLAY), REPLAY_MINUTES);
  assert.equal(minutesOf(0), SIM_MINUTES);
  assert.deepEqual(REPLAY_MINUTES.slice(0, SIM_MINUTES.length), [...SIM_MINUTES]);
});
