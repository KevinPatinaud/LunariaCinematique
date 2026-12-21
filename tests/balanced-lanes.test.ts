import test from "node:test";
import assert from "node:assert/strict";
import { previewWave } from "../src/shared/game/balancedLanes.js";
import { waveSchedule, type WaveDefinition } from "../src/shared/game/types.js";

const wave: WaveDefinition = {
  id: "balanced",
  groups: [
    { id: "later", enemyId: "runner", count: 8, lane: -1, start: 2, interval: 2 },
    { id: "fixed", enemyId: "runner", count: 4, lane: 3, start: 0.5, interval: 2 },
    { id: "zone", enemyId: "plaque", count: 2, lane: -1, start: 1, interval: 3,
      placement: { rowMin: 1, rowMax: 2, colMin: 5, colMax: 6 } },
    { id: "early", enemyId: "cigarette", count: 9, lane: -1, start: 0, interval: 2 },
    { id: "odd", enemyId: "runner", count: 6, lane: -1, start: 1, interval: 2 },
  ],
};

test("a single draw across interleaved groups preserves fixed lanes, placements and tie order", () => {
  const snapshot = structuredClone(wave);
  const first = new Set<number>();
  for (let sample = 0; sample < 100; sample++) {
    const preview = previewWave(wave, sample);
    assert.deepEqual(preview, previewWave(wave, sample));
    assert.deepEqual(preview.map(({previewLane, ...s}) => s), waveSchedule(wave));
    const counts = [0, 0, 0, 0, 0];
    let last = -1;
    for (const item of preview) {
      if (item.groupId === "fixed" || item.groupId === "zone") {
        assert.equal(item.previewLane, item.lane);
        continue;
      }
      if (last < 0) first.add(item.previewLane);
      assert.notEqual(last, item.previewLane);
      last = item.previewLane;
      counts[last]++;
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
    }
    assert.deepEqual(counts.sort(), [4, 4, 5, 5, 5]);
  }
  assert.equal(first.size, 5);
  assert.deepEqual(wave, snapshot);
});

test("resampling a single mobile arrival visibly changes its lane", () => {
  const single = { ...wave, groups: [{ ...wave.groups[0], count: 1 }] };
  for (let i = 1; i < 100; i++)
    assert.notEqual(previewWave(single, i)[0].previewLane, previewWave(single, i - 1)[0].previewLane);
});

test("an aligned burst of twenty remains balanced even after twenty other mobile spawns", () => {
  const groups = [10, 4, 6, 20].map((count, i) => ({
    ...wave.groups[0], id: String(i), start: [0, 0, 0, 50][i],
    interval: [5, 11, 8, 0.4][i], count,
  }));
  const schedule = previewWave({id: "burst", groups});
  const burst = schedule.filter((s) => s.at >= 50);
  for (let row = 0; row < 5; row++)
    assert.equal(burst.filter((s) => s.previewLane === row).length, 4);
});
