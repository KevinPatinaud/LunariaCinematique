import { waveSchedule, type WaveDefinition } from "./types.js";

/** A stable illustration of the scheduling rule. Godot draws its own combat seed. */
export function previewWave(wave: WaveDefinition, sample = 0) {
  // Space successive samples apart so even a single arrival changes on click.
  let state = Math.imul(sample + 1, 0x9e3779b1) >>> 0;
  const bag: number[] = [];
  let previous = -1;
  return waveSchedule(wave).map((arrival) => {
    if (arrival.placement || arrival.lane >= 0)
      return { ...arrival, previewLane: arrival.lane };

    // The full bag is in lane order, so its first choice can skip the
    // preceding lane by index without removing it from this round.
    let excluded = -1;
    if (!bag.length) {
      bag.push(0, 1, 2, 3, 4);
      excluded = previous;
    }
    const size = bag.length - Number(excluded >= 0);
    let index = Math.floor((state / 0x100000000) * size);
    state = (Math.imul(state ^ (state >>> 16), 1664525) + 1013904223) >>> 0;
    if (excluded >= 0 && index >= excluded) index++;
    previous = bag.splice(index, 1)[0];
    return { ...arrival, previewLane: previous };
  });
}
